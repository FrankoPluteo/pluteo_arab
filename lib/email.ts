import { Resend } from 'resend';
import type { ExtraOrderLine } from '@/lib/testers';
import { giftCardEmailImage } from '@/lib/giftCards';
import { COMPANY, companyAddressLine } from '@/lib/company';
import { RETURNS_PATH, WITHDRAWAL_DAYS, WITHDRAWAL_PATH } from '@/lib/returnPolicy';
import { absoluteUrl } from '@/lib/urls';
import {
  companyDetails,
  noticeLead,
  noticeSections,
  sampleForm,
  type Block,
  type Inline,
} from '@/lib/withdrawalNotice';

/** Company name and registered address for email footers (lib/company.ts). */
const COMPANY_LINE = `${COMPANY.legalName} &nbsp;&middot;&nbsp; ${companyAddressLine() ?? ''}`;

const resend = new Resend(process.env.RESEND_API_KEY);

/*
 * Header logo of the black-header emails (order confirmation, abandoned cart 1 and 2,
 * loyalty code). The image is a 360x230 copy of public/Pluteo_logo_white_on_black.png
 * cropped to the logo, shown at half size for sharp retina screens. Its background is
 * #231F20, so the header cell uses exactly that colour and no edge shows. The
 * linear-gradient repeats the colour as a background image, which Gmail's dark mode
 * leaves alone, so the cell and the picture stay the same colour there too.
 */
const EMAIL_HEADER_BG = '#231F20';
const EMAIL_LOGO_URL = 'https://www.pluteo.shop/Pluteo_logo_white_on_black_email.png';

function headerCellAttrs(padding: string): string {
  return `bgcolor="${EMAIL_HEADER_BG}" style="background-color:${EMAIL_HEADER_BG};background-image:linear-gradient(${EMAIL_HEADER_BG},${EMAIL_HEADER_BG});padding:${padding};text-align:center;"`;
}

function headerLogo(marginBottom = 0): string {
  return `<img src="${EMAIL_LOGO_URL}" alt="Pluteo" width="180" height="115" style="display:block;margin:0 auto ${marginBottom}px auto;width:180px;height:115px;border:0;outline:none;text-decoration:none;" />`;
}

/**
 * true: the order confirmation carries the full notice on the right of withdrawal and the
 * NN 105/2026 sample form (withdrawalNoticeHtml). false (default): only links to /povrat
 * and /raskid plus the company details. Set the env var EMAIL_FULL_WITHDRAWAL_NOTICE=true
 * (and redeploy) to bring the full text back.
 */
const EMAIL_FULL_WITHDRAWAL_NOTICE = process.env.EMAIL_FULL_WITHDRAWAL_NOTICE === 'true';

// Shared shell for the two abandoned-cart emails — same visual language as the
// order confirmation email (dark header bar, Montserrat, black/gray palette,
// uppercase CTA button) but stripped down to a single short message.
function abandonedCartEmailShell(opts: {
  title: string;
  bodyHtml: string;
  footerExtraHtml?: string;
}): string {
  return `
<!DOCTYPE html>
<html lang="hr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${opts.title}</title>
</head>
<body style="margin:0;padding:0;background-color:#F7F7F7;font-family:'Montserrat',Arial,sans-serif;">

  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F7F7F7;padding:24px 0;">
    <tr>
      <td align="center">
        <table width="480" cellpadding="0" cellspacing="0" border="0" style="max-width:480px;width:100%;background-color:#ffffff;">

          <!-- Header -->
          <tr>
            <td ${headerCellAttrs('24px 32px 24px 32px')}>
              ${headerLogo()}
            </td>
          </tr>

          <!-- Main Content -->
          <tr>
            <td style="padding:36px 32px 32px 32px;">
              ${opts.bodyHtml}
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#F7F7F7;padding:22px 32px;border-top:1px solid #E5E5E5;text-align:center;">
              <img
                src="https://pluteo.shop/Pluteo%20Logo%20Icon.svg"
                alt="Pluteo"
                width="26"
                height="15"
                style="display:block;margin:0 auto 12px auto;opacity:0.25;"
              />
              <p style="margin:0 0 10px 0;font-size:9px;color:#BBBBBB;letter-spacing:0.5px;">${COMPANY_LINE}</p>
              ${opts.footerExtraHtml ?? ''}
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>

</body>
</html>`;
}

function ctaButtonHtml(label: string, href: string): string {
  return `
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0;">
                <tr>
                  <td align="center">
                    <a href="${href}" style="display:inline-block;padding:14px 36px;background-color:#111111;color:#ffffff;text-decoration:none;font-size:10px;font-weight:400;letter-spacing:2.5px;text-transform:uppercase;">${label}</a>
                  </td>
                </tr>
              </table>`;
}

function promoNoteHtml(text: string): string {
  return `
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F7F7F7;margin-bottom:24px;">
                <tr>
                  <td style="padding:12px 16px;font-size:12px;color:#2E7D32;line-height:1.7;">${text}</td>
                </tr>
              </table>`;
}

export async function sendAbandonedCartEmail1(vars: {
  customerEmail: string;
  firstName: string;
  itemName: string;
  checkoutLink: string;
  promoCode?: string | null;
}) {
  const subject = `Ostalo je u košarici, ${vars.firstName} 🌙`;

  const bodyHtml = `
              <p style="margin:0 0 18px 0;font-size:14px;color:#111111;font-weight:400;">Bok ${vars.firstName},</p>
              <p style="margin:0 0 14px 0;font-size:13px;color:#888888;line-height:1.9;font-weight:300;">Primijetili smo da je tvoja narudžba ostala nedovršena: <strong style="color:#111111;font-weight:500;">${vars.itemName}</strong> te čeka u košarici.</p>
              <p style="margin:0;font-size:13px;color:#888888;line-height:1.9;font-weight:300;">Ako te nešto zbunilo tijekom plaćanja ili se stranica jednostavno zatvorila, evo linka da nastaviš točno odande gdje si stao/la:</p>
              ${ctaButtonHtml('Dovrši narudžbu', vars.checkoutLink)}
              ${vars.promoCode ? promoNoteHtml(`Tvoj kod <strong>${vars.promoCode}</strong> još uvijek vrijedi, popust je već primijenjen.`) : ''}
              <p style="margin:0 0 4px 0;font-size:13px;color:#888888;line-height:1.9;font-weight:300;">Ako imaš bilo kakvo pitanje o proizvodu ili dostavi, samo odgovori na ovaj mail, tu smo.</p>
              <p style="margin:18px 0 0 0;font-size:13px;color:#111111;">Pluteo tim 🤍</p>`;

  const text = [
    `Bok ${vars.firstName},`,
    `Primijetili smo da je tvoja narudžba ostala nedovršena: ${vars.itemName} te čeka u košarici.`,
    `Ako te nešto zbunilo tijekom plaćanja ili se stranica jednostavno zatvorila, evo linka da nastaviš točno odande gdje si stao/la:`,
    `Dovrši narudžbu → ${vars.checkoutLink}`,
    ...(vars.promoCode ? [`Tvoj kod ${vars.promoCode} još uvijek vrijedi, popust je već primijenjen.`] : []),
    `Ako imaš bilo kakvo pitanje o proizvodu ili dostavi, samo odgovori na ovaj mail, tu smo.`,
    `Pluteo tim 🤍`,
  ].join('\n\n');

  try {
    const { data, error } = await resend.emails.send({
      from: 'Pluteo <orders@pluteo.shop>',
      replyTo: 'pluteoinfo@gmail.com',
      to: [vars.customerEmail],
      subject,
      html: abandonedCartEmailShell({ title: subject, bodyHtml }),
      text,
    });

    if (error) {
      console.error('Abandoned cart email 1 error:', error);
      return { success: false, error };
    }

    return { success: true, data };
  } catch (error) {
    console.error('Failed to send abandoned cart email 1:', error);
    return { success: false, error };
  }
}

export async function sendAbandonedCartEmail2(vars: {
  customerEmail: string;
  firstName: string;
  itemName: string;
  checkoutLink: string;
  unsubscribeLink: string;
  promoCode?: string | null;
  expiryDate?: string | null;
}) {
  const subject = `${vars.itemName}, link je istekao, evo novog`;
  const validity = vars.expiryDate ? `vrijedi još do ${vars.expiryDate}` : 'uskoro istječe';

  const bodyHtml = `
              <p style="margin:0 0 18px 0;font-size:14px;color:#111111;font-weight:400;">Bok ${vars.firstName},</p>
              <p style="margin:0;font-size:13px;color:#888888;line-height:1.9;font-weight:300;">Tvoj link za plaćanje je istekao, pa smo ti pripremili novi: <strong style="color:#111111;font-weight:500;">${vars.itemName}</strong> je i dalje rezerviran za tebe.</p>
              ${ctaButtonHtml('Dovrši narudžbu', vars.checkoutLink)}
              ${vars.promoCode ? promoNoteHtml(`Samo napomena: tvoj kod <strong>${vars.promoCode}</strong> ${validity}, ne želimo da ga propustiš.`) : ''}
              <p style="margin:0 0 4px 0;font-size:13px;color:#888888;line-height:1.9;font-weight:300;">Ako si se predomislio/la ili imaš pitanje prije kupnje, javi nam se odgovorom na ovaj mail.</p>
              <p style="margin:18px 0 0 0;font-size:13px;color:#111111;">Pluteo tim 🤍</p>`;

  const footerExtraHtml = `
              <p style="margin:0;font-size:9px;color:#CCCCCC;letter-spacing:0.3px;">Ne želiš više primati podsjetnike za košaricu? <a href="${vars.unsubscribeLink}" style="color:#CCCCCC;text-decoration:underline;">Odjavi se ovdje</a>.</p>`;

  const text = [
    `Bok ${vars.firstName},`,
    `Tvoj link za plaćanje je istekao, pa smo ti pripremili novi: ${vars.itemName} je i dalje rezerviran za tebe.`,
    `Dovrši narudžbu → ${vars.checkoutLink}`,
    ...(vars.promoCode ? [`Samo napomena: tvoj kod ${vars.promoCode} ${validity}, ne želimo da ga propustiš.`] : []),
    `Ako si se predomislio/la ili imaš pitanje prije kupnje, javi nam se odgovorom na ovaj mail.`,
    `Pluteo tim 🤍`,
    `Ne želiš više primati podsjetnike za košaricu? Odjavi se ovdje: ${vars.unsubscribeLink}`,
  ].join('\n\n');

  try {
    const { data, error } = await resend.emails.send({
      from: 'Pluteo <orders@pluteo.shop>',
      replyTo: 'pluteoinfo@gmail.com',
      to: [vars.customerEmail],
      subject,
      html: abandonedCartEmailShell({ title: subject, bodyHtml, footerExtraHtml }),
      text,
    });

    if (error) {
      console.error('Abandoned cart email 2 error:', error);
      return { success: false, error };
    }

    return { success: true, data };
  } catch (error) {
    console.error('Failed to send abandoned cart email 2:', error);
    return { success: false, error };
  }
}

// dd.mm.yyyy. in Croatian time. Built by hand because hr-HR locale output varies between
// Node/ICU versions (it can insert spaces after the dots).
export function formatDateHr(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Zagreb',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${get('day')}.${get('month')}.${get('year')}.`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Plain text alert to the shop inbox. Never throws: Vercel Hobby keeps runtime logs for
// only about an hour, so this is the durable record, and it must never break its caller.
export async function sendInternalAlert(subject: string, text: string): Promise<void> {
  try {
    const { error } = await resend.emails.send({
      from: 'Pluteo <orders@pluteo.shop>',
      to: ['pluteoinfo@gmail.com'],
      subject,
      text,
    });
    if (error) console.error('Internal alert email error:', error);
  } catch (error) {
    console.error('Failed to send internal alert email:', error);
  }
}

export interface LoyaltyEmailVars {
  firstName: string;
  code: string;
  expiresAt: Date;
  promoLink: string;
  unsubscribeLink: string;
}

// Post purchase thank you with a one time 20% code. Same visual language as the order
// confirmation (600px card, black header bar, Montserrat, gray palette, uppercase CTA,
// same footer), with only the content changed.
export function buildLoyaltyEmail(vars: LoyaltyEmailVars): { subject: string; html: string; text: string } {
  const subject = 'Naša zahvala za tvoju narudžbu';
  const greeting = vars.firstName ? `Bok ${vars.firstName},` : 'Bok,';
  const expiry = formatDateHr(vars.expiresAt);
  const year = new Date().getFullYear();

  const html = `
<!DOCTYPE html>
<html lang="hr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F7F7F7;font-family:'Montserrat',Arial,sans-serif;">

  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F7F7F7;padding:24px 0;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;width:100%;background-color:#ffffff;">

          <!-- Header -->
          <tr>
            <td ${headerCellAttrs('24px 32px 24px 32px')}>
              ${headerLogo()}
            </td>
          </tr>

          <!-- Main Content -->
          <tr>
            <td style="padding:36px 32px 36px 32px;">

              <p style="margin:0 0 6px 0;font-size:14px;color:#111111;font-weight:400;">${escapeHtml(greeting)}</p>
              <p style="margin:0 0 20px 0;font-size:13px;color:#888888;line-height:1.9;font-weight:300;">hvala ti na povjerenju i narudžbi. Puno nam znači.</p>
              <p style="margin:0 0 20px 0;font-size:13px;color:#888888;line-height:1.9;font-weight:300;">Kao malu zahvalu, evo tvog osobnog koda za 20% popusta na sve:</p>

              <!-- Code -->
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F7F7F7;margin-bottom:12px;">
                <tr>
                  <td align="center" style="padding:18px;font-size:24px;font-weight:500;letter-spacing:6px;color:#111111;">${escapeHtml(vars.code)}</td>
                </tr>
              </table>

              <p style="margin:0 0 28px 0;font-size:13px;color:#888888;line-height:1.9;font-weight:300;text-align:center;">Vrijedi do ${expiry}</p>

              <!-- CTA Button -->
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:32px;">
                <tr>
                  <td align="center">
                    <a href="${escapeHtml(vars.promoLink)}" style="display:inline-block;padding:14px 36px;background-color:#111111;color:#ffffff;text-decoration:none;font-size:10px;font-weight:400;letter-spacing:2.5px;text-transform:uppercase;">Iskoristi popust</a>
                  </td>
                </tr>
              </table>

              <p style="margin:0;font-size:13px;color:#111111;font-weight:400;">Tvoj Pluteo</p>

            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#F7F7F7;padding:22px 32px;border-top:1px solid #E5E5E5;text-align:center;">
              <img
                src="https://pluteo.shop/Pluteo%20Logo%20Icon.svg"
                alt="Pluteo"
                width="30"
                height="17"
                style="display:block;margin:0 auto 12px auto;opacity:0.25;"
              />
              <p style="margin:0 0 4px 0;font-size:10px;color:#AAAAAA;letter-spacing:0.5px;">${COMPANY_LINE} &nbsp;&middot;&nbsp; OIB: 87510848203</p>
              <p style="margin:0 0 12px 0;font-size:10px;color:#AAAAAA;letter-spacing:0.5px;">IBAN: HR5524020061101312303</p>
              <p style="margin:0 0 12px 0;font-size:10px;color:#AAAAAA;">&copy; ${year} Pluteo &nbsp;&middot;&nbsp; <a href="https://pluteo.shop" style="color:#AAAAAA;text-decoration:none;">pluteo.shop</a></p>
              <p style="margin:0;font-size:10px;color:#AAAAAA;">Ne želiš više primati ponude i novosti? <a href="${escapeHtml(vars.unsubscribeLink)}" style="color:#AAAAAA;text-decoration:underline;">Odjavi se ovdje</a>.</p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>

</body>
</html>`;

  const text = [
    greeting,
    'hvala ti na povjerenju i narudžbi. Puno nam znači.',
    'Kao malu zahvalu, evo tvog osobnog koda za 20% popusta na sve:',
    vars.code,
    `Vrijedi do ${expiry}`,
    `Iskoristi popust: ${vars.promoLink}`,
    'Tvoj Pluteo',
    `Ne želiš više primati ponude i novosti? Odjavi se ovdje: ${vars.unsubscribeLink}`,
  ].join('\n\n');

  return { subject, html, text };
}

export async function sendLoyaltyEmail(
  vars: LoyaltyEmailVars & { customerEmail: string; idempotencyKey: string }
) {
  const { subject, html, text } = buildLoyaltyEmail(vars);

  try {
    const payload = {
      from: 'Pluteo <orders@pluteo.shop>',
      replyTo: 'pluteoinfo@gmail.com',
      to: [vars.customerEmail],
      subject,
      html,
      text,
      headers: {
        'List-Unsubscribe': `<${vars.unsubscribeLink}>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
    };

    // Retry on Resend's rate limit; the idempotency key makes retries safe.
    let { data, error } = await resend.emails.send(payload, { idempotencyKey: vars.idempotencyKey });
    for (const delayMs of [1000, 2000, 4000]) {
      if (error?.name !== 'rate_limit_exceeded') break;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      ({ data, error } = await resend.emails.send(payload, { idempotencyKey: vars.idempotencyKey }));
    }

    if (error) {
      console.error('Loyalty email error:', error);
      return { success: false as const, error };
    }

    return { success: true as const, data };
  } catch (error) {
    console.error('Failed to send loyalty email:', error);
    return { success: false as const, error };
  }
}

/**
 * The full notice on the right of withdrawal and the sample form (NN 105/2026, Prilog I), for
 * the order confirmation: the same text as /povrat (lib/withdrawalNotice.ts), so the customer
 * has it on a durable medium. Links to the withdrawal function carry the order number.
 */
function withdrawalNoticeHtml(hr: boolean, orderNumber: string): string {
  const withdrawalUrl = `${absoluteUrl(WITHDRAWAL_PATH)}?narudzba=${encodeURIComponent(orderNumber)}`;
  const href = (target: string) =>
    target === WITHDRAWAL_PATH ? withdrawalUrl : target.startsWith('/') ? absoluteUrl(target) : target;
  const inline = (parts: Inline[]) =>
    parts
      .map((part) =>
        typeof part === 'string'
          ? escapeHtml(part)
          : `<a href="${escapeHtml(href(part.href))}" style="color:#111111;">${escapeHtml(part.text)}</a>`
      )
      .join('');
  const text = 'font-size:12px;color:#666666;line-height:1.7;font-weight:300;';
  const block = (b: Block) =>
    b.kind === 'p'
      ? `<p style="margin:0 0 8px 0;${text}">${inline(b.parts)}</p>`
      : `<ul style="margin:0 0 8px 0;padding-left:18px;${text}">${b.items
          .map((item) => `<li style="margin:0 0 4px 0;">${inline(item)}</li>`)
          .join('')}</ul>`;
  const heading = (title: string) =>
    `<p style="margin:18px 0 6px 0;font-size:10px;font-weight:500;color:#111111;letter-spacing:1.5px;text-transform:uppercase;">${escapeHtml(title)}</p>`;

  const details = companyDetails(hr);
  const form = sampleForm(hr);

  return `
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:32px;">
                <tr>
                  <td style="border-top:1px solid #E5E5E5;padding:24px 0 0 0;">
                    <p style="margin:0 0 8px 0;font-size:11px;font-weight:500;color:#111111;letter-spacing:2px;text-transform:uppercase;">${hr ? 'Obavijest o pravu na jednostrani raskid ugovora' : 'Information on the right of withdrawal'}</p>
                    <p style="margin:0 0 12px 0;${text}">${escapeHtml(noticeLead(hr))}</p>
                    <p style="margin:0 0 4px 0;font-size:12px;line-height:1.8;"><a href="${escapeHtml(withdrawalUrl)}" style="color:#111111;">${hr ? 'Raskid ugovora' : 'Withdraw from contract'}</a> &nbsp;&middot;&nbsp; <a href="${escapeHtml(absoluteUrl(RETURNS_PATH))}" style="color:#111111;">${hr ? 'Povrat robe i raskid ugovora' : 'Returns and withdrawal'}</a></p>
                    ${noticeSections(hr)
                      .map((section) => heading(section.title) + section.blocks.map(block).join(''))
                      .join('')}
                    ${heading(details.title)}
                    <p style="margin:0 0 8px 0;${text}">${details.lines.map(inline).join('<br />')}</p>
                    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:18px;border:1px solid #E5E5E5;">
                      <tr>
                        <td style="padding:16px 18px;">
                          <p style="margin:0 0 4px 0;font-size:10px;font-weight:500;color:#111111;letter-spacing:1.5px;text-transform:uppercase;">${escapeHtml(form.title)}</p>
                          <p style="margin:0 0 10px 0;${text}"><em>${escapeHtml(form.note)}</em></p>
                          <p style="margin:0 0 10px 0;${text}">${escapeHtml(form.recipient)}</p>
                          ${form.lines.map((line) => `<p style="margin:0 0 8px 0;${text}">${escapeHtml(line)}</p>`).join('')}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>`;
}

/**
 * The default withdrawal block of the order confirmation: one sentence, links to the full
 * notice and form (/povrat) and to the withdrawal function (/raskid, order number filled in),
 * and the company details. See EMAIL_FULL_WITHDRAWAL_NOTICE for the full text.
 */
function withdrawalLinksHtml(hr: boolean, orderNumber: string): string {
  const withdrawalUrl = `${absoluteUrl(WITHDRAWAL_PATH)}?narudzba=${encodeURIComponent(orderNumber)}`;
  const text = 'font-size:12px;color:#666666;line-height:1.7;font-weight:300;';
  const link = (href: string, label: string) =>
    `<a href="${escapeHtml(href)}" style="color:#111111;">${escapeHtml(label)}</a>`;
  const inline = (parts: Inline[]) =>
    parts
      .map((part) =>
        typeof part === 'string'
          ? escapeHtml(part)
          : link(part.href.startsWith('/') ? absoluteUrl(part.href) : part.href, part.text)
      )
      .join('');
  const details = companyDetails(hr);

  return `
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:32px;">
                <tr>
                  <td style="border-top:1px solid #E5E5E5;padding:24px 0 0 0;">
                    <p style="margin:0 0 8px 0;font-size:10px;font-weight:500;color:#111111;letter-spacing:2px;text-transform:uppercase;">${hr ? 'Pravo na raskid ugovora' : 'Right of withdrawal'}</p>
                    <p style="margin:0 0 8px 0;${text}">${escapeHtml(
                      hr
                        ? `Ugovor možete jednostrano raskinuti u roku od ${WITHDRAWAL_DAYS} dana od primitka robe, bez navođenja razloga.`
                        : `You may withdraw from the contract within ${WITHDRAWAL_DAYS} days of receiving the goods, without giving any reason.`
                    )}</p>
                    <p style="margin:0 0 16px 0;font-size:12px;line-height:1.8;">${link(
                      absoluteUrl(RETURNS_PATH),
                      hr
                        ? 'Obavijest o pravu na jednostrani raskid ugovora, upute za povrat i obrazac'
                        : 'Information on the right of withdrawal, return instructions and form'
                    )} &nbsp;&middot;&nbsp; ${link(withdrawalUrl, hr ? 'Raskid ugovora' : 'Withdraw from contract')}</p>
                    <p style="margin:0 0 4px 0;font-size:10px;font-weight:500;color:#111111;letter-spacing:1.5px;text-transform:uppercase;">${escapeHtml(details.title)}</p>
                    <p style="margin:0;${text}">${details.lines.map(inline).join('<br />')}</p>
                  </td>
                </tr>
              </table>`;
}

/** The product fields of an order line (Order.items JSON) that the order emails show. */
interface OrderEmailProduct {
  name: string;
  price: number;
  discountAmount: number;
  concentration: string;
  size: number | string;
  brand: { name: string };
}

export interface OrderConfirmationData {
  orderNumber: string;
  customerEmail: string;
  customerName: string;
  customerPhone?: string | null;
  items: { quantity: number; product: OrderEmailProduct }[];
  testerItem?: { product: OrderEmailProduct } | null;
  /** Paid testers and sets (Order.extraItems). */
  extraItems?: ExtraOrderLine[];
  total: number;
  subtotal?: number;
  shippingCost?: number;
  deliveryMethod?: string;
  boxnowLockerAddress?: string | null;
  boxnowLockerName?: string | null;
  shippingAddress?: string | null;
  shippingCity?: string | null;
  shippingZip?: string | null;
  promoCode?: string | null;
  promoDiscount?: number;
  paidAt?: Date | null;
  language?: 'en' | 'hr';
}

/**
 * The order confirmation: the customer's HTML email and the shop's plain-text copy. Kept
 * apart from sending so a sample can be sent to one address (scripts/send-sample-order-email.ts).
 */
export function buildOrderConfirmationEmail(orderData: OrderConfirmationData) {
  const isHr = orderData.language === 'hr';
  const extraItems = orderData.extraItems ?? [];
  // Gift card codes made for this order (one per card), shown in their own block.
  const giftCardCodes = extraItems.flatMap((line) =>
    line.type === 'giftcard' ? (line.giftCard?.codes ?? []).map((c) => ({ ...c, amount: line.giftCard!.amount })) : []
  );
  const hasGiftCards = extraItems.some((line) => line.type === 'giftcard');
  // Only gift cards: nothing ships (lib/giftCards.ts EMAIL_DELIVERY).
  const emailOnly = orderData.deliveryMethod === 'email';

  const orderDate = orderData.paidAt
    ? new Date(orderData.paidAt).toLocaleDateString('hr-HR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    : new Date().toLocaleDateString('hr-HR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });

  const shipping = orderData.shippingCost ?? 0;
  const promoDiscount = orderData.promoDiscount ?? 0;
  const subtotal =
    orderData.subtotal ?? orderData.total - shipping + promoDiscount;

  let deliveryAddress = '';
  if (emailOnly) {
    deliveryAddress = isHr ? 'E-pošta (poklon bon)' : 'Email (gift card)';
  } else if (orderData.deliveryMethod === 'boxnow' && orderData.boxnowLockerAddress) {
    deliveryAddress = `BOX NOW: ${orderData.boxnowLockerAddress}`;
  } else if (orderData.shippingAddress) {
    const parts = [
      orderData.shippingAddress,
      orderData.shippingCity,
      orderData.shippingZip,
    ].filter(Boolean);
    deliveryAddress = parts.join(', ');
  }

  const txt = {
    subject: isHr
      ? `Potvrda narudžbe #${orderData.orderNumber}`
      : `Order Confirmation #${orderData.orderNumber}`,
    headerTitle: isHr ? 'Hvala na vašoj narudžbi' : 'Thank You for Your Order',
    headerSub: isHr
      ? `Narudžba potvrđena &nbsp;·&nbsp; #${orderData.orderNumber}`
      : `Order confirmed &nbsp;·&nbsp; #${orderData.orderNumber}`,
    greeting: isHr ? `Pozdrav ${orderData.customerName},` : `Hi ${orderData.customerName},`,
    intro: emailOnly
      ? isHr
        ? 'Vaša narudžba je potvrđena. Kod poklon bona nalazi se ispod: možete ga proslijediti ili ispisati.'
        : 'Your order has been confirmed. Your gift card code is below: forward it or print it.'
      : isHr
        ? 'Vaša narudžba je potvrđena i mi je pripremamo. Dobit ćete obavijest o dostavi čim vaš paket bude na putu.'
        : "Your order has been confirmed and we're getting it ready. You'll receive a shipping update as soon as your package is on its way.",
    giftCard: isHr ? 'Poklon bon' : 'Gift card',
    giftCardMeta: isHr ? 'Kod je u ovoj poruci' : 'The code is in this email',
    giftCardTitle: isHr ? 'Vaš poklon bon' : 'Your gift card',
    giftCardTitlePlural: isHr ? 'Vaši poklon bonovi' : 'Your gift cards',
    giftCardCodeLabel: (amount: number) => (isHr ? `Kod poklon bona · ${amount} €` : `Gift card code · ${amount} €`),
    giftCardCta: isHr ? 'Iskoristi poklon bon' : 'Use the gift card',
    giftCardHow: isHr
      ? 'Kod se upisuje u košarici na pluteo.shop i umanjuje narudžbu za iznos bona. Jednokratan je: iznos koji narudžba ne iskoristi ne prenosi se.'
      : 'Enter the code in the cart on pluteo.shop and it takes the card\'s amount off that order. It works once: whatever the order does not use is not kept.',
    giftCardValid: (date: string) => (isHr ? `Vrijedi do ${date}` : `Valid until ${date}`),
    giftCardPending: isHr
      ? 'Kod poklon bona poslat ćemo vam u zasebnoj poruci uskoro.'
      : 'We will send your gift card code in a separate email shortly.',
    orderSummary: isHr ? 'Sažetak narudžbe' : 'Order Summary',
    colProduct: isHr ? 'Proizvod' : 'Product',
    colQty: isHr ? 'Kol.' : 'Qty',
    colPrice: isHr ? 'Cijena' : 'Price',
    freeTester: isHr ? 'BESPLATNI TESTER' : 'FREE TESTER',
    tester: 'Tester 5 ml',
    mysteryContents: isHr ? 'Iznenađenje: 5 testera po našem izboru' : 'A surprise: 5 testers of our choosing',
    free: isHr ? 'BESPLATNO' : 'FREE',
    subtotalLabel: isHr ? 'Međuzbroj' : 'Subtotal',
    promoLabel: isHr ? 'Promo' : 'Promo',
    shippingLabel: isHr ? 'Dostava' : 'Shipping',
    shippingMethodLabel: emailOnly
      ? isHr ? 'E-pošta' : 'Email'
      : orderData.deliveryMethod === 'boxnow' ? 'BOX NOW Locker' : 'GLS Standard',
    shippingFree: isHr ? 'Besplatno' : 'Free',
    totalLabel: isHr ? 'Ukupno' : 'Total',
    buyer: isHr ? 'Kupac' : 'Buyer',
    delivery: isHr ? 'Dostava' : 'Delivery',
    orderDateLabel: isHr ? 'Datum narudžbe' : 'Order date',
    contactLabel: isHr ? 'Kontakt' : 'Contact',
    thankYouTitle: isHr ? 'Hvala što ste odabrali Pluteo' : 'Thank you for choosing Pluteo',
    thankYouBody: isHr
      ? 'Cijenimo vaše povjerenje i jedva čekamo podijeliti naše mirise s vama. Ako imate pitanja, slobodno nas kontaktirajte na'
      : 'We appreciate your trust and look forward to sharing our fragrances with you. If you have any questions, feel free to reach out at',
    cta: isHr ? 'Nastavi kupovinu' : 'Continue Shopping',
  };

  // Gift cards: each card's picture with its code under it, at the top of the email so the
  // code is the first thing seen (and in the inbox preview line).
  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString('hr-HR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const giftCardBlock = !hasGiftCards
    ? ''
    : `
              <!-- Gift card codes -->
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 36px 0;">
                <tr>
                  <td style="padding-bottom:10px;border-bottom:2px solid #111111;">
                    <span style="font-size:10px;font-weight:500;letter-spacing:2.5px;color:#111111;text-transform:uppercase;">${giftCardCodes.length > 1 ? txt.giftCardTitlePlural : txt.giftCardTitle}</span>
                  </td>
                </tr>
                ${
                  giftCardCodes.length > 0
                    ? giftCardCodes
                        .map((c) => {
                          const image = giftCardEmailImage(c.amount);
                          return `
                <tr>
                  <td align="center" style="padding:24px 0 0 0;">
                    ${image ? `<img src="${image}" width="400" alt="${txt.giftCard} ${c.amount} €" style="display:block;width:100%;max-width:400px;height:auto;border:0;margin:0 auto 18px auto;" />` : ''}
                    <div style="font-size:10px;font-weight:500;letter-spacing:2.5px;color:#888888;text-transform:uppercase;margin-bottom:8px;">${txt.giftCardCodeLabel(c.amount)}</div>
                    <table cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto;">
                      <tr>
                        <td style="padding:18px 28px;border:2px solid #111111;background-color:#F7F7F7;font-family:'Courier New',Courier,monospace;font-size:30px;font-weight:700;letter-spacing:5px;color:#111111;text-align:center;">${escapeHtml(c.code)}</td>
                      </tr>
                    </table>
                    <div style="font-size:12px;color:#888888;margin-top:10px;">${txt.giftCardValid(formatDate(c.expiresAt))}</div>
                  </td>
                </tr>`;
                        })
                        .join('')
                    : `
                <tr>
                  <td style="padding:16px 0 4px 0;font-size:13px;color:#555555;">${txt.giftCardPending}</td>
                </tr>`
                }
                <tr>
                  <td align="center" style="padding:22px 0 0 0;font-size:12px;color:#888888;line-height:1.7;">${txt.giftCardHow}</td>
                </tr>
                ${
                  giftCardCodes.length > 0
                    ? `<tr>
                  <td align="center" style="padding:18px 0 0 0;">
                    <a href="https://www.pluteo.shop/products" style="display:inline-block;padding:14px 36px;background-color:#111111;color:#ffffff;text-decoration:none;font-size:10px;font-weight:400;letter-spacing:2.5px;text-transform:uppercase;">${txt.giftCardCta}</a>
                  </td>
                </tr>`
                    : ''
                }
              </table>`;
  // Inbox preview text (hidden in the email itself): the code(s) straight away.
  const preheader = giftCardCodes.length
    ? `${giftCardCodes.length > 1 ? txt.giftCardTitlePlural : txt.giftCardTitle}: ${giftCardCodes.map((c) => c.code).join(', ')}`
    : '';

  const customerHtml = `
<!DOCTYPE html>
<html lang="${isHr ? 'hr' : 'en'}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${txt.subject}</title>
</head>
<body style="margin:0;padding:0;background-color:#F7F7F7;font-family:'Montserrat',Arial,sans-serif;">
  ${preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(preheader)}</div>` : ''}

  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F7F7F7;padding:24px 0;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;width:100%;background-color:#ffffff;">

          <!-- Header -->
          <tr>
            <td ${headerCellAttrs('24px 32px 36px 32px')}>
              ${headerLogo(20)}
              <table width="24" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto 20px auto;"><tr><td style="height:1px;background:rgba(255,255,255,0.2);font-size:0;line-height:0;">&nbsp;</td></tr></table>
              <p style="margin:0 0 8px 0;font-size:9px;font-weight:400;letter-spacing:3px;color:rgba(255,255,255,0.4);text-transform:uppercase;">${txt.headerSub}</p>
              <h1 style="margin:0;color:rgba(255,255,255,0.9);font-size:16px;font-weight:300;letter-spacing:2px;text-transform:uppercase;">${txt.headerTitle}</h1>
            </td>
          </tr>

          <!-- Main Content -->
          <tr>
            <td style="padding:36px 32px 28px 32px;">

              <!-- Greeting -->
              <p style="margin:0 0 6px 0;font-size:14px;color:#111111;font-weight:400;">${txt.greeting}</p>
              <p style="margin:0 0 32px 0;font-size:13px;color:#888888;line-height:1.9;font-weight:300;">${txt.intro}</p>
${giftCardBlock}
              <!-- Order Items -->
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:6px;">
                <tr>
                  <td colspan="3" style="padding-bottom:10px;border-bottom:2px solid #111111;">
                    <span style="font-size:10px;font-weight:500;letter-spacing:2.5px;color:#111111;text-transform:uppercase;">${txt.orderSummary}</span>
                  </td>
                </tr>
                <tr style="background-color:#F7F7F7;">
                  <td style="padding:9px 8px 9px 0;font-size:10px;font-weight:400;color:#AAAAAA;text-transform:uppercase;letter-spacing:1px;">${txt.colProduct}</td>
                  <td style="padding:9px 8px;font-size:10px;font-weight:400;color:#AAAAAA;text-transform:uppercase;letter-spacing:1px;text-align:center;">${txt.colQty}</td>
                  <td style="padding:9px 0 9px 8px;font-size:10px;font-weight:400;color:#AAAAAA;text-transform:uppercase;letter-spacing:1px;text-align:right;">${txt.colPrice}</td>
                </tr>
                ${orderData.items
                  .map((item) => {
                    const lineTotal = (
                      (item.product.price - item.product.discountAmount) *
                      item.quantity
                    ).toFixed(2);
                    return `
                <tr>
                  <td style="padding:14px 8px 14px 0;border-bottom:1px solid #E5E5E5;vertical-align:top;">
                    <div style="font-size:13px;font-weight:500;color:#111111;">${item.product.brand.name} – ${item.product.name}</div>
                    <div style="font-size:11px;color:#AAAAAA;margin-top:3px;">${item.product.concentration} &nbsp;·&nbsp; ${item.product.size} ml</div>
                  </td>
                  <td style="padding:14px 8px;border-bottom:1px solid #E5E5E5;text-align:center;vertical-align:top;font-size:13px;color:#888888;">&times;${item.quantity}</td>
                  <td style="padding:14px 0 14px 8px;border-bottom:1px solid #E5E5E5;text-align:right;vertical-align:top;font-size:13px;font-weight:500;color:#111111;">&euro;${lineTotal}</td>
                </tr>`;
                  })
                  .join('')}
                ${extraItems
                  .map((line) => {
                    const lineTotal = (line.unitPrice * line.quantity).toFixed(2);
                    const title =
                      line.type === 'giftcard'
                        ? `${txt.giftCard} ${line.giftCard?.amount ?? line.unitPrice} €`
                        : line.type === 'tester'
                        ? `${line.product?.brandName ?? ''} – ${line.product?.name ?? ''}`
                        : escapeHtml(isHr ? line.set?.nameHr || line.set?.name || line.label : line.set?.name || line.label);
                    const meta =
                      line.type === 'giftcard'
                        ? txt.giftCardMeta
                        : line.type === 'tester'
                        ? txt.tester
                        : line.set?.kind === 'mystery'
                          ? txt.mysteryContents
                          : (line.picks ?? []).map((p) => `${p.brandName} ${p.name}`).join(', ');
                    // A free promo gift reads "BESPLATNO", not €0.00.
                    const priceCell = line.freeGift
                      ? `<span style="color:#2E7D32;">${txt.free}</span>`
                      : `&euro;${lineTotal}`;
                    return `
                <tr>
                  <td style="padding:14px 8px 14px 0;border-bottom:1px solid #E5E5E5;vertical-align:top;">
                    <div style="font-size:13px;font-weight:500;color:#111111;">${title}</div>
                    <div style="font-size:11px;color:#AAAAAA;margin-top:3px;line-height:1.6;">${meta}</div>
                  </td>
                  <td style="padding:14px 8px;border-bottom:1px solid #E5E5E5;text-align:center;vertical-align:top;font-size:13px;color:#888888;">&times;${line.quantity}</td>
                  <td style="padding:14px 0 14px 8px;border-bottom:1px solid #E5E5E5;text-align:right;vertical-align:top;font-size:13px;font-weight:500;color:#111111;">${priceCell}</td>
                </tr>`;
                  })
                  .join('')}
                ${orderData.testerItem ? `
                <tr>
                  <td style="padding:10px 8px 10px 0;border-bottom:1px solid #E5E5E5;vertical-align:top;">
                    <div style="display:inline-block;font-size:9px;font-weight:500;letter-spacing:1.5px;color:#888888;text-transform:uppercase;background:#F7F7F7;border:1px solid #E5E5E5;padding:2px 6px;margin-bottom:4px;">${txt.freeTester}</div>
                    <div style="font-size:12px;color:#555555;">${orderData.testerItem.product.brand.name} – ${orderData.testerItem.product.name}</div>
                    <div style="font-size:10px;color:#AAAAAA;margin-top:2px;">${orderData.testerItem.product.concentration} &nbsp;·&nbsp; ${orderData.testerItem.product.size} ml</div>
                  </td>
                  <td style="padding:10px 8px;border-bottom:1px solid #E5E5E5;text-align:center;vertical-align:top;font-size:12px;color:#AAAAAA;">&times;1</td>
                  <td style="padding:10px 0 10px 8px;border-bottom:1px solid #E5E5E5;text-align:right;vertical-align:top;font-size:12px;font-weight:500;color:#2E7D32;">${txt.free}</td>
                </tr>` : ''}
              </table>

              <!-- Pricing Breakdown -->
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:32px;">
                <tr>
                  <td style="padding:10px 0 4px 0;font-size:13px;color:#888888;">${txt.subtotalLabel}</td>
                  <td style="padding:10px 0 4px 0;font-size:13px;color:#888888;text-align:right;">&euro;${subtotal.toFixed(2)}</td>
                </tr>
                ${
                  promoDiscount > 0
                    ? `<tr>
                  <td style="padding:6px 0;font-size:13px;color:#2E7D32;">${txt.promoLabel}${orderData.promoCode ? ' (' + orderData.promoCode + ')' : ''}</td>
                  <td style="padding:6px 0;font-size:13px;color:#2E7D32;text-align:right;">&minus;&euro;${promoDiscount.toFixed(2)}</td>
                </tr>`
                    : ''
                }
                <tr>
                  <td style="padding:6px 0;font-size:13px;color:#888888;">${txt.shippingLabel} &nbsp;<span style="font-size:11px;color:#AAAAAA;">(${txt.shippingMethodLabel})</span></td>
                  <td style="padding:6px 0;font-size:13px;color:#888888;text-align:right;">${shipping === 0 ? `<span style="color:#2E7D32;">${txt.shippingFree}</span>` : '&euro;' + shipping.toFixed(2)}</td>
                </tr>
                <tr>
                  <td colspan="2" style="padding:4px 0;border-top:1px solid #E5E5E5;font-size:0;line-height:0;">&nbsp;</td>
                </tr>
                <tr>
                  <td style="padding:10px 0 0 0;font-size:14px;font-weight:500;color:#111111;">${txt.totalLabel}</td>
                  <td style="padding:10px 0 0 0;font-size:16px;font-weight:500;color:#111111;text-align:right;">&euro;${orderData.total.toFixed(2)}</td>
                </tr>
              </table>

              <!-- Buyer + Delivery -->
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:28px;">
                <tr>
                  <td width="50%" style="vertical-align:top;padding-right:16px;">
                    <div style="font-size:9px;font-weight:500;letter-spacing:2.5px;color:#111111;text-transform:uppercase;margin-bottom:10px;padding-bottom:6px;border-bottom:1px solid #E5E5E5;">${txt.buyer}</div>
                    <div style="font-size:13px;color:#111111;font-weight:400;margin-bottom:4px;">${orderData.customerName}</div>
                    <div style="font-size:12px;color:#888888;margin-bottom:3px;">${orderData.customerEmail}</div>
                    ${orderData.customerPhone ? `<div style="font-size:12px;color:#888888;">${orderData.customerPhone}</div>` : ''}
                  </td>
                  <td width="50%" style="vertical-align:top;padding-left:16px;">
                    <div style="font-size:9px;font-weight:500;letter-spacing:2.5px;color:#111111;text-transform:uppercase;margin-bottom:10px;padding-bottom:6px;border-bottom:1px solid #E5E5E5;">${txt.delivery}</div>
                    <div style="font-size:12px;color:#888888;line-height:1.7;">${deliveryAddress || '&mdash;'}</div>
                  </td>
                </tr>
              </table>

              <!-- Date + Contact row -->
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F7F7F7;margin-bottom:28px;">
                <tr>
                  <td style="padding:14px 18px;">
                    <table width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td style="font-size:9px;color:#AAAAAA;text-transform:uppercase;letter-spacing:2px;">${txt.orderDateLabel}</td>
                        <td style="font-size:9px;color:#AAAAAA;text-transform:uppercase;letter-spacing:2px;text-align:right;">${txt.contactLabel}</td>
                      </tr>
                      <tr>
                        <td style="font-size:13px;color:#111111;font-weight:400;padding-top:5px;">${orderDate}</td>
                        <td style="font-size:13px;font-weight:400;padding-top:5px;text-align:right;"><a href="mailto:pluteoinfo@gmail.com" style="color:#111111;text-decoration:none;">pluteoinfo@gmail.com</a></td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Thank You Message -->
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:32px;">
                <tr>
                  <td style="border-top:1px solid #E5E5E5;border-bottom:1px solid #E5E5E5;padding:20px 0;">
                    <p style="margin:0 0 6px 0;font-size:10px;font-weight:400;color:#111111;letter-spacing:2px;text-transform:uppercase;">${txt.thankYouTitle}</p>
                    <p style="margin:0;font-size:12px;color:#AAAAAA;line-height:1.9;font-weight:300;">${txt.thankYouBody} <a href="mailto:pluteoinfo@gmail.com" style="color:#111111;text-decoration:none;">pluteoinfo@gmail.com</a>.</p>
                  </td>
                </tr>
              </table>

              <!-- CTA Button -->
              <table width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="center">
                    <a href="https://pluteo.shop/products" style="display:inline-block;padding:14px 36px;background-color:#111111;color:#ffffff;text-decoration:none;font-size:10px;font-weight:400;letter-spacing:2.5px;text-transform:uppercase;">${txt.cta}</a>
                  </td>
                </tr>
              </table>

              <!-- Right of withdrawal (ZZP): links to /povrat and /raskid, or the full notice (EMAIL_FULL_WITHDRAWAL_NOTICE) -->
              <div style="height:32px;line-height:32px;font-size:0;">&nbsp;</div>
              ${
                EMAIL_FULL_WITHDRAWAL_NOTICE
                  ? withdrawalNoticeHtml(isHr, orderData.orderNumber)
                  : withdrawalLinksHtml(isHr, orderData.orderNumber)
              }

            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#F7F7F7;padding:22px 32px;border-top:1px solid #E5E5E5;text-align:center;">
              <img
                src="https://pluteo.shop/Pluteo%20Logo%20Icon.svg"
                alt="Pluteo"
                width="30"
                height="17"
                style="display:block;margin:0 auto 12px auto;opacity:0.25;"
              />
              <p style="margin:0 0 4px 0;font-size:10px;color:#AAAAAA;letter-spacing:0.5px;">${COMPANY_LINE} &nbsp;&middot;&nbsp; OIB: 87510848203</p>
              <p style="margin:0 0 12px 0;font-size:10px;color:#AAAAAA;letter-spacing:0.5px;">IBAN: HR5524020061101312303</p>
              <p style="margin:0;font-size:10px;color:#AAAAAA;">&copy; 2026 Pluteo &nbsp;&middot;&nbsp; <a href="https://pluteo.shop" style="color:#AAAAAA;text-decoration:none;">pluteo.shop</a></p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>

</body>
</html>`;

  const shippingMethodLabel = emailOnly
    ? 'E-pošta (samo poklon bonovi, ništa se ne šalje)'
    : orderData.deliveryMethod === 'boxnow' ? 'BOX NOW Locker' : 'GLS Standard';

  const internalLines: string[] = [
    `NARUDŽBA: #${orderData.orderNumber}`,
    `Datum: ${orderDate}`,
    '',
    '--- KUPAC ---',
    `Ime:     ${orderData.customerName}`,
    `Email:   ${orderData.customerEmail}`,
    `Telefon: ${orderData.customerPhone || '—'}`,
    '',
    '--- ARTIKLI ---',
    ...orderData.items.map((item, i) => {
      const unitPrice = (item.product.price - item.product.discountAmount).toFixed(2);
      return `${i + 1}. ${item.product.brand.name} – ${item.product.name} | ${item.product.concentration} | ${item.product.size} ml | x${item.quantity} | €${unitPrice} kom`;
    }),
  ];

  let lineNumber = orderData.items.length;
  for (const line of extraItems) {
    lineNumber += 1;
    internalLines.push(
      line.freeGift
        ? `${lineNumber}. [GRATIS PROMO] ${line.label} | x${line.quantity}`
        : `${lineNumber}. ${line.label} | x${line.quantity} | €${line.unitPrice.toFixed(2)} kom`
    );
    if (line.type === 'giftcard') {
      const codes = line.giftCard?.codes ?? [];
      internalLines.push(
        codes.length
          ? `   Kodovi (poslani kupcu e-poštom): ${codes.map((c) => c.code).join(', ')}`
          : '   KODOVI NISU IZRAĐENI: izradi ih i pošalji kupcu'
      );
    }
    if (line.type === 'set') {
      const kindNote = line.set?.kind === 'mystery' ? ' (MYSTERY: kupac ne zna sadržaj)' : '';
      internalLines.push(
        line.picks?.length
          ? `   Sadržaj${kindNote}: ${line.picks.map((p) => `${p.brandName} ${p.name}`).join(', ')}`
          : `   Sadržaj${kindNote}: nije zadan, odaberi pri pakiranju`
      );
    }
  }

  if (orderData.testerItem) {
    internalLines.push(
      `[BESPLATNI TESTER] ${orderData.testerItem.product.brand.name} – ${orderData.testerItem.product.name} | ${orderData.testerItem.product.concentration} | ${orderData.testerItem.product.size} ml`
    );
  }

  internalLines.push(
    '',
    '--- CIJENE ---',
    `Međuzbroj:  €${subtotal.toFixed(2)}`,
  );

  if (promoDiscount > 0) {
    internalLines.push(
      `Promo${orderData.promoCode ? ' (' + orderData.promoCode + ')' : ''}: -€${promoDiscount.toFixed(2)}`
    );
  }

  internalLines.push(
    `Dostava:    ${shipping === 0 ? 'Besplatno' : '€' + shipping.toFixed(2)}`,
    `UKUPNO:     €${orderData.total.toFixed(2)}`,
    '',
    '--- DOSTAVA ---',
    `Metoda:  ${shippingMethodLabel}`,
    `Adresa:  ${deliveryAddress || '—'}`,
  );

  const internalText = internalLines.join('\n');

  return {
    subject: txt.subject,
    html: customerHtml,
    internalSubject: `[NOVA NARUDŽBA] #${orderData.orderNumber} - €${orderData.total.toFixed(2)}`,
    internalText,
  };
}

export async function sendOrderConfirmation(orderData: OrderConfirmationData) {
  const email = buildOrderConfirmationEmail(orderData);

  try {
    const { data, error } = await resend.emails.send({
      from: 'Pluteo <orders@pluteo.shop>',
      replyTo: 'pluteoinfo@gmail.com',
      to: [orderData.customerEmail],
      subject: email.subject,
      html: email.html,
    });

    if (error) {
      console.error('Customer email error:', error);
      return { success: false, error };
    }

    console.log('Customer email sent successfully:', data);

    try {
      await resend.emails.send({
        from: 'Pluteo <orders@pluteo.shop>',
        to: ['pluteoinfo@gmail.com'],
        subject: email.internalSubject,
        text: email.internalText,
      });
    } catch (internalErr) {
      console.error('Internal notification email failed (non-fatal):', internalErr);
    }

    return { success: true, data };
  } catch (error) {
    console.error('Failed to send email:', error);
    return { success: false, error };
  }
}
