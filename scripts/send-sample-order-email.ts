/**
 * Sends a sample order confirmation to one address, to check how it looks: a gift card order
 * with made-up codes that work nowhere. Nothing is written to the database and the shop's
 * internal copy is not sent.
 *
 *   npx tsx scripts/send-sample-order-email.ts someone@example.com [hr|en]
 */
import './loadEnv';
import { Resend } from 'resend';
import { buildOrderConfirmationEmail } from '../lib/email';
import { EMAIL_DELIVERY, giftCardExpiry, giftCardOrderLine, type GiftCardAmount } from '../lib/giftCards';
import { generateGiftCardCodeString } from '../lib/giftCardCodes';

const to = process.argv[2];
const language = process.argv[3] === 'en' ? 'en' : 'hr';
if (!to || !to.includes('@')) {
  console.error('Usage: npx tsx scripts/send-sample-order-email.ts <email> [hr|en]');
  process.exit(1);
}

const expiresAt = giftCardExpiry(new Date()).toISOString();
const card = (amount: GiftCardAmount) => {
  const line = giftCardOrderLine(amount, 1);
  line.giftCard = { amount, codes: [{ code: generateGiftCardCodeString(), expiresAt }] };
  return line;
};
const extraItems = [card(20), card(100)];

const email = buildOrderConfirmationEmail({
  orderNumber: 'TEST-0000',
  customerEmail: to,
  customerName: 'Test Kupac',
  items: [],
  extraItems,
  subtotal: 120,
  shippingCost: 0,
  total: 120,
  deliveryMethod: EMAIL_DELIVERY,
  paidAt: new Date(),
  language,
});

new Resend(process.env.RESEND_API_KEY).emails
  .send({
    from: 'Pluteo <orders@pluteo.shop>',
    replyTo: 'pluteoinfo@gmail.com',
    to: [to],
    subject: `[TEST] ${email.subject}`,
    html: email.html,
  })
  .then(({ data, error }) => {
    if (error) throw error;
    console.log('Sent', data?.id, 'codes:', extraItems.map((l) => l.giftCard?.codes?.[0].code).join(', '));
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
