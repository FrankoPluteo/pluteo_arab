import { NextResponse } from 'next/server';
import { Resend } from 'resend';
import { prisma } from '@/lib/prisma';
import { COMPANY } from '@/lib/company';
import { formatDateHr } from '@/lib/email';
import { checkWithdrawalRateLimit, getClientIp } from '@/lib/rateLimit';
import {
  customerReceiptEmail,
  formatSubmittedAt,
  parseWithdrawal,
  shopNoticeEmail,
  statementText,
  type OrderMatch,
} from '@/lib/withdrawal';

const resend = new Resend(process.env.RESEND_API_KEY);
const FROM = 'Pluteo <orders@pluteo.shop>';

/** Looks the order up only to tell the shop what it is; never decides whether the withdrawal stands. */
async function findOrder(orderNumber: string, email: string): Promise<OrderMatch | null> {
  try {
    const order = await prisma.order.findUnique({
      where: { orderNumber },
      select: {
        customerEmail: true,
        createdAt: true,
        deliveredAt: true,
        shippingMethod: true,
        paymentStatus: true,
      },
    });
    if (!order) return { found: false };
    return {
      found: true,
      emailMatches: order.customerEmail.trim().toLowerCase() === email,
      orderedOn: formatDateHr(order.createdAt),
      deliveredOn: order.deliveredAt ? formatDateHr(order.deliveredAt) : null,
      shippingMethod: order.shippingMethod,
      paymentStatus: order.paymentStatus,
    };
  } catch (error) {
    console.error('Withdrawal: order lookup failed:', error);
    return null;
  }
}

// POST /api/raskid: the confirm step of the withdrawal function (čl. 81.a ZZP, lib/withdrawal.ts)
export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }

  // Honeypot: people never see this field, so anything in it was filled in by a bot.
  if (typeof body.website === 'string' && body.website.trim() !== '') {
    return NextResponse.json({ ok: true });
  }

  const parsed = parseWithdrawal(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  const statement = parsed.statement;
  const hr = statement.language === 'hr';

  if (await checkWithdrawalRateLimit(getClientIp(request))) {
    return NextResponse.json(
      {
        error: hr
          ? `Previše pokušaja. Pošaljite izjavu e-poštom na ${COMPANY.email}.`
          : `Too many attempts. Please send your statement by email to ${COMPANY.email}.`,
      },
      { status: 429 }
    );
  }

  const submitted = new Date();
  const submittedAt = formatSubmittedAt(submitted);
  const reference = `RAS-${submitted.getTime().toString(36).toUpperCase()}`;
  const order = await findOrder(statement.orderNumber, statement.email);

  const receipt = customerReceiptEmail(statement, submittedAt, reference);
  const notice = shopNoticeEmail(statement, submittedAt, reference, order);

  const [receiptResult, noticeResult] = await Promise.allSettled([
    // The shop gets a blind copy of exactly what the customer was sent.
    resend.emails.send({
      from: FROM,
      to: [statement.email],
      bcc: [COMPANY.email],
      replyTo: COMPANY.email,
      subject: receipt.subject,
      html: receipt.html,
      text: receipt.text,
    }),
    resend.emails.send({
      from: FROM,
      to: [COMPANY.email],
      replyTo: statement.email,
      subject: notice.subject,
      html: notice.html,
      text: notice.text,
    }),
  ]);

  const failed = (result: PromiseSettledResult<{ error: unknown }>) =>
    result.status === 'rejected' || Boolean(result.value.error);

  if (failed(noticeResult)) {
    console.error('Withdrawal: shop notice failed:', noticeResult);
  }
  if (failed(receiptResult)) {
    console.error('Withdrawal: customer receipt failed:', receiptResult);
    return NextResponse.json(
      {
        error: hr
          ? `Potvrdu nismo uspjeli poslati. Pokušajte ponovno ili pošaljite izjavu e-poštom na ${COMPANY.email}.`
          : `We couldn't send your receipt. Please try again or send your statement by email to ${COMPANY.email}.`,
      },
      { status: 502 }
    );
  }

  return NextResponse.json({
    ok: true,
    reference,
    submittedAt,
    statement: statementText(statement),
  });
}
