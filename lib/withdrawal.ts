/**
 * The online withdrawal function (čl. 81.a Zakona o zaštiti potrošača, NN 59/2026).
 *
 * The law asks for: a clearly labelled function ("raskid ugovora"); a form where the customer
 * gives or confirms their name, the contract (order) and the email address the receipt goes
 * to; a separate confirm button ("potvrditi raskid ugovora" or similar); and, straight after,
 * a receipt on a durable medium (email) with the content of the statement and the date and
 * time it was submitted. The statement counts as on time if it was sent before the
 * withdrawal period ran out, so it is never refused here for being late or for an order
 * number we can't find: those are for the shop to look at, not for the form to decide.
 */
import { COMPANY, companyAddressLine } from '@/lib/company';
import {
  CHEAPEST_STANDARD_SHIPPING,
  RETURNS_PATH,
  RETURN_SHIPPING_DAYS,
  REFUND_MAX_DAYS,
  REFUND_USUAL_WORKING_DAYS,
  formatEuro,
} from '@/lib/returnPolicy';
import { absoluteUrl } from '@/lib/urls';

export interface WithdrawalStatement {
  name: string;
  orderNumber: string;
  email: string;
  /** Withdrawing from the whole order rather than from some products. */
  wholeOrder: boolean;
  /** The products withdrawn from, as the customer wrote them (empty for the whole order). */
  products: string;
  language: 'hr' | 'en';
}

const LIMITS = { name: 120, orderNumber: 60, email: 200, products: 2000 };
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Checks and tidies the form's fields. Returns the reason in the customer's language on failure. */
export function parseWithdrawal(
  body: unknown
): { ok: true; statement: WithdrawalStatement } | { ok: false; error: string } {
  const input = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const language = input.language === 'en' ? 'en' : 'hr';
  const hr = language === 'hr';
  const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

  const name = text(input.name);
  const orderNumber = text(input.orderNumber).toUpperCase();
  const email = text(input.email).toLowerCase();
  const wholeOrder = input.wholeOrder === true;
  const products = wholeOrder ? '' : text(input.products);

  if (!name || !orderNumber || !email || (!wholeOrder && !products)) {
    return { ok: false, error: hr ? 'Ispunite sva obavezna polja.' : 'Please fill in all required fields.' };
  }
  if (!EMAIL_PATTERN.test(email)) {
    return { ok: false, error: hr ? 'Provjerite adresu e-pošte.' : 'Please check your email address.' };
  }
  if (
    name.length > LIMITS.name ||
    orderNumber.length > LIMITS.orderNumber ||
    email.length > LIMITS.email ||
    products.length > LIMITS.products
  ) {
    return { ok: false, error: hr ? 'Neko je polje predugo.' : 'One of the fields is too long.' };
  }

  return { ok: true, statement: { name, orderNumber, email, wholeOrder, products, language } };
}

/** "08.12.2026. 14:32:05" in Croatian time: the receipt states when the statement came in. */
export function formatSubmittedAt(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Zagreb',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${get('day')}.${get('month')}.${get('year')}. ${get('hour')}:${get('minute')}:${get('second')}`;
}

/** The statement itself, worded like the sample form in NN 105/2026 (Prilog I, Dio II). */
export function statementText(s: WithdrawalStatement): string {
  if (s.language === 'en') {
    return `I hereby give notice that I withdraw from my contract of sale of the following goods: ${
      s.wholeOrder ? 'the whole order' : s.products
    } (order ${s.orderNumber}).`;
  }
  return `Ovim izjavljujem da jednostrano raskidam ugovor o prodaji sljedeće robe: ${
    s.wholeOrder ? 'cijela narudžba' : s.products
  } (narudžba ${s.orderNumber}).`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function rowsHtml(rows: [string, string][]): string {
  return rows
    .map(
      ([label, value]) => `
        <tr>
          <td style="padding:6px 16px 6px 0;font-size:12px;color:#888888;vertical-align:top;white-space:nowrap;">${escapeHtml(label)}</td>
          <td style="padding:6px 0;font-size:14px;color:#111111;white-space:pre-wrap;">${escapeHtml(value)}</td>
        </tr>`
    )
    .join('');
}

function shell(title: string, inner: string, lang: 'hr' | 'en'): string {
  const address = companyAddressLine();
  return `<!DOCTYPE html>
<html lang="${lang}">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background:#F7F7F7;font-family:Arial,Helvetica,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F7F7F7;">
    <tr><td align="center" style="padding:24px 12px;">
      <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background:#ffffff;border:1px solid #E5E5E5;">
        <tr><td style="padding:32px;">
          <p style="margin:0 0 20px 0;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#111111;">${escapeHtml(title)}</p>
          ${inner}
        </td></tr>
        <tr><td style="background:#F7F7F7;padding:18px 32px;border-top:1px solid #E5E5E5;text-align:center;font-size:10px;color:#AAAAAA;line-height:1.7;">
          ${escapeHtml(COMPANY.legalName)}${address ? ` &middot; ${escapeHtml(address)}` : ''}${COMPANY.oib ? ` &middot; OIB: ${COMPANY.oib}` : ''}<br />
          ${escapeHtml(COMPANY.email)}${COMPANY.phone ? ` &middot; ${escapeHtml(COMPANY.phone)}` : ''}
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

/**
 * The receipt for the customer (čl. 81.a st. 6): the content of the statement and the date and
 * time it was submitted, plus what happens next.
 */
export function customerReceiptEmail(s: WithdrawalStatement, submittedAt: string, reference: string) {
  const hr = s.language === 'hr';
  const statement = statementText(s);
  const address = `${COMPANY.legalName}, ${companyAddressLine()}`;
  const policyUrl = absoluteUrl(RETURNS_PATH);

  const subject = hr
    ? `Potvrda primitka izjave o raskidu ugovora (narudžba ${s.orderNumber})`
    : `Receipt of your withdrawal (order ${s.orderNumber})`;

  const rows: [string, string][] = hr
    ? [
        ['Izjava', statement],
        ['Ime i prezime', s.name],
        ['Broj narudžbe', s.orderNumber],
        ['Proizvodi', s.wholeOrder ? 'Cijela narudžba' : s.products],
        ['E-pošta za potvrdu', s.email],
        ['Datum i vrijeme podnošenja', `${submittedAt} (po hrvatskom vremenu)`],
        ['Broj zaprimanja', reference],
      ]
    : [
        ['Statement', statement],
        ['Name', s.name],
        ['Order number', s.orderNumber],
        ['Products', s.wholeOrder ? 'The whole order' : s.products],
        ['Email for this receipt', s.email],
        ['Submitted on', `${submittedAt} (Croatian time)`],
        ['Reference', reference],
      ];

  const nextSteps = hr
    ? [
        `Robu nam vratite najkasnije ${RETURN_SHIPPING_DAYS} dana od danas. Ako je narudžba stigla putem BOX NOW-a, upute za povrat BOX NOW-om poslat ćemo vam e-poštom. Ostale narudžbe vratite poštom ili dostavnom službom na adresu: ${address}. Uz pošiljku navedite broj narudžbe.`,
        `Izravne troškove povrata snosite sami, osim ako je roba oštećena, neispravna ili nije ona koju ste naručili.`,
        `Vraćamo sve uplate, uključujući trošak dostave do iznosa najjeftinijeg standardnog načina dostave (${CHEAPEST_STANDARD_SHIPPING.name}, ${formatEuro(CHEAPEST_STANDARD_SHIPPING.cost, true)}). Novac vraćamo istim načinom plaćanja, u pravilu unutar ${REFUND_USUAL_WORKING_DAYS} radnih dana, a najkasnije ${REFUND_MAX_DAYS} dana od primitka ove izjave. Povrat možemo zadržati dok ne primimo robu ili dokaz da je poslana.`,
      ]
    : [
        `Please send the goods back within ${RETURN_SHIPPING_DAYS} days from today. If your order came by BOX NOW, we will email you instructions for returning it with BOX NOW. Other orders go back by post or courier to: ${address}. Please include your order number.`,
        `You bear the direct cost of the return, unless the goods are damaged, faulty or not what you ordered.`,
        `We refund all payments, including delivery up to the cost of the cheapest standard delivery (${CHEAPEST_STANDARD_SHIPPING.name}, ${formatEuro(CHEAPEST_STANDARD_SHIPPING.cost, false)}). We refund with the same payment method, usually within ${REFUND_USUAL_WORKING_DAYS} working days and no later than ${REFUND_MAX_DAYS} days after receiving this statement. We may withhold the refund until we receive the goods or proof that they were sent.`,
      ];

  const intro = hr
    ? `Poštovani/a ${s.name}, zaprimili smo vašu izjavu o jednostranom raskidu ugovora. Ovo je potvrda o njezinu primitku.`
    : `Dear ${s.name}, we have received your statement withdrawing from the contract. This email confirms its receipt.`;

  const html = shell(
    hr ? 'Potvrda primitka izjave o raskidu' : 'Withdrawal received',
    `
      <p style="margin:0 0 16px 0;font-size:14px;color:#333333;line-height:1.6;">${escapeHtml(intro)}</p>
      <table cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px 0;">${rowsHtml(rows)}</table>
      <p style="margin:0 0 8px 0;font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#111111;">${hr ? 'Što slijedi' : 'What happens next'}</p>
      ${nextSteps.map((p) => `<p style="margin:0 0 10px 0;font-size:13px;color:#555555;line-height:1.6;">${escapeHtml(p)}</p>`).join('')}
      <p style="margin:16px 0 0 0;font-size:13px;color:#555555;line-height:1.6;">${hr ? 'Uvjeti povrata' : 'Return policy'}: <a href="${policyUrl}" style="color:#111111;">${policyUrl}</a></p>
    `,
    s.language
  );

  const text = [
    intro,
    '',
    ...rows.map(([label, value]) => `${label}: ${value}`),
    '',
    ...nextSteps,
    '',
    `${hr ? 'Uvjeti povrata' : 'Return policy'}: ${policyUrl}`,
    '',
    `${COMPANY.legalName}, ${companyAddressLine()}, ${COMPANY.email}`,
  ].join('\n');

  return { subject, html, text };
}

/** What the order in the database says, to help the shop handle the withdrawal. */
export interface OrderMatch {
  found: boolean;
  emailMatches?: boolean;
  orderedOn?: string;
  deliveredOn?: string | null;
  shippingMethod?: string;
  paymentStatus?: string;
}

/** The notice for the shop's inbox; replying goes to the customer. */
export function shopNoticeEmail(
  s: WithdrawalStatement,
  submittedAt: string,
  reference: string,
  order: OrderMatch | null
) {
  const orderLines: [string, string][] = !order
    ? [['Narudžba u bazi', 'nije provjereno (baza nedostupna)']]
    : !order.found
      ? [['Narudžba u bazi', 'NIJE PRONAĐENA - provjeri broj s kupcem']]
      : [
          ['Narudžba u bazi', 'pronađena'],
          ['E-pošta se podudara', order.emailMatches ? 'da' : 'NE'],
          ['Naručeno', order.orderedOn ?? '-'],
          ['Dostavljeno (zapis)', order.deliveredOn ?? 'nema zapisa'],
          ['Dostava', order.shippingMethod === 'boxnow' ? 'BOX NOW - kupcu poslati upute za povrat' : order.shippingMethod ?? '-'],
          ['Plaćanje', order.paymentStatus ?? '-'],
        ];

  const rows: [string, string][] = [
    ['Izjava', statementText({ ...s, language: 'hr' })],
    ['Ime i prezime', s.name],
    ['Broj narudžbe', s.orderNumber],
    ['Proizvodi', s.wholeOrder ? 'Cijela narudžba' : s.products],
    ['E-pošta kupca', s.email],
    ['Zaprimljeno', `${submittedAt} (po hrvatskom vremenu)`],
    ['Broj zaprimanja', reference],
    ['Jezik', s.language],
    ...orderLines,
  ];

  const subject = `[Pluteo] Raskid ugovora - ${s.orderNumber} - ${s.name}`;
  const html = shell(
    'Raskid ugovora (funkcija na webu)',
    `
      <table cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px 0;">${rowsHtml(rows)}</table>
      <p style="margin:0;font-size:12px;color:#888888;line-height:1.6;">Kupcu je automatski poslana potvrda primitka. Odgovor na ovaj mail ide kupcu. Rok za povrat novca: najkasnije ${REFUND_MAX_DAYS} dana od zaprimanja.</p>
    `,
    'hr'
  );
  const text = rows.map(([label, value]) => `${label}: ${value}`).join('\n');
  return { subject, html, text };
}
