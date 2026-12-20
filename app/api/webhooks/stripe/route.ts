import { NextResponse, after } from 'next/server';
import { stripe } from '@/lib/stripe';
import { prisma } from '@/lib/prisma';
import { sendInternalAlert, sendOrderConfirmation } from '@/lib/email';
import { createBoxNowDeliveryRequest } from '@/lib/boxnow';
import { releaseCartReservations, safelyDecrementStock } from '@/lib/cartReservation';
import { addBuyerToKupci } from '@/lib/resendContacts';
import { recordPurchase } from '@/lib/subscribers';
import { captureServerEvent } from '@/lib/posthogServer';
import { parseExtraItems } from '@/lib/testers';
import { issueGiftCardCodes } from '@/lib/giftCardCodes';

const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || '';

export async function POST(request: Request) {
  try {
    const body = await request.text();
    const signature = request.headers.get('stripe-signature');

    if (!signature) {
      console.error('No signature found');
      return NextResponse.json({ error: 'No signature' }, { status: 400 });
    }

    let event;
    try {
      event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
    } catch (err: any) {
      console.error('Webhook signature verification failed:', err.message);
      return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
    }

    console.log('Webhook event received:', event.type);

    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object;
        console.log('Checkout session completed:', session.id);

        try {
          // Bug 3 fix: use updateMany with a guard on current status so only the FIRST
          // webhook delivery transitions the order to 'paid'.  Stripe retries return the
          // same event, so count === 0 means we already processed this session — skip.
          const { count } = await prisma.order.updateMany({
            where: { stripeSessionId: session.id, paymentStatus: { not: 'paid' } },
            data: {
              paymentStatus: 'paid',
              stripePaymentId: session.payment_intent as string,
              paidAt: new Date(),
            },
          });

          if (count === 0) {
            console.log('No unpaid order for session (already processed, or no order has this session id):', session.id);
            break;
          }

          const order = await prisma.order.findUnique({
            where: { stripeSessionId: session.id },
          });

          if (!order) {
            console.error('Order not found after update for session:', session.id);
            break;
          }

          // Fiscalization via Minimax runs in the background after this handler returns —
          // it must never block or fail the Stripe webhook response (see fiscalizeOrder).
          // Imported lazily so a module load failure in the Minimax/pdf-parse chain can't
          // take down the whole webhook route (payment status, stock, confirmation email).
          after(async () => {
            try {
              const { fiscalizeOrder } = await import('@/lib/minimax/fiscalize');
              await fiscalizeOrder(order.id);
            } catch (fiscalError) {
              console.error(`Fiscalization could not run for order ${order.orderNumber}:`, fiscalError);
            }
          });

          // Put the buyer in the Resend "Kupci" segment (creating the contact if needed) and in
          // "Newsletter" unless they ticked the opt-out or unsubscribed earlier (a purchase
          // never resubscribes anyone). Background + fully caught: a Resend failure must
          // never affect the order or webhook.
          after(async () => {
            try {
              const outcome = await addBuyerToKupci({
                email: order.customerEmail,
                fullName: order.customerName,
                optOut: order.newsletterOptOut,
              });
              console.log(`Kupci sync for order ${order.orderNumber}:`, outcome);
              await recordPurchase(order.customerEmail, outcome.newsletter);
            } catch (kupciError) {
              console.error(`Kupci sync failed for order ${order.orderNumber}:`, kupciError);
              const message = kupciError instanceof Error ? kupciError.message : String(kupciError);
              await sendInternalAlert(
                `[KUPCI] sync failed for ${order.customerEmail}`,
                `Kupci sync failed for ${order.customerEmail} (order ${order.orderNumber}): ${message}`
              );
            }
          });

          const items = JSON.parse(order.items as string);
          const testerItem = (order as any).testerItem
            ? JSON.parse((order as any).testerItem as string)
            : null;
          const cartSessionId = session.metadata?.cartSessionId;

          // PostHog purchase, joined to the browser session through the distinct_id that
          // /api/checkout put in the metadata. Without analytics consent no person profile
          // is created. Background, like the syncs above: it never affects the order.
          after(async () => {
            const consented = session.metadata?.analytics_consent === '1';
            const toCents = (amount: number) => Math.round(amount * 100) / 100;
            const purchased = items as {
              product: { id: string; name: string; brand?: { name: string } };
              unitPrice: number;
              quantity: number;
            }[];
            await captureServerEvent(session.metadata?.ph_distinct_id || order.id, 'purchase', {
              order_id: order.id,
              order_number: order.orderNumber,
              value: toCents(order.total),
              currency: 'EUR',
              items: purchased.map((item) => ({
                product_id: item.product.id,
                name: item.product.name,
                brand: item.product.brand?.name,
                price: toCents(item.unitPrice),
                quantity: item.quantity,
              })),
              products: purchased.map((item) => ({
                id: item.product.id,
                name: item.product.name,
                brand: item.product.brand?.name ?? null,
                price: toCents(item.unitPrice),
                quantity: item.quantity,
              })),
              item_count: purchased.reduce((sum, item) => sum + item.quantity, 0),
              promo_code: order.promoCode ?? null,
              influencer_code: order.affiliateCode ?? null,
              // Same session as the browser visit; only with consent, as before nothing
              // else about a visitor without consent is joined up.
              ...(consented && session.metadata?.ph_session_id ? { $session_id: session.metadata.ph_session_id } : {}),
              ...(consented ? {} : { $process_person_profile: false }),
            });
          });

          // Handle stock: reservation was already deducted when item was added to cart,
          // and its hold is kept in lockstep with this Stripe session's expiry (extended
          // at checkout-session creation, see /api/checkout) — so under normal operation
          // the reservation below is still present and no further deduction is needed.
          // Each item is isolated in its own try/catch, and the fallback deduction is
          // clamp-safe (never throws, never goes negative), so a problem with one line
          // item can never cascade into skipping the confirmation email, affiliate
          // conversion, or promo tracking below.
          for (const item of items) {
            try {
              if (cartSessionId) {
                const { count } = await prisma.cartReservation.deleteMany({
                  where: { cartSessionId, productId: item.product.id },
                });

                if (count === 0) {
                  // Reservation was already gone (expired despite the extended hold, or a
                  // legacy/edge case) — deduct now via the clamped, non-throwing path.
                  await safelyDecrementStock(item.product.id, item.quantity, order.orderNumber);
                }
                // count > 0: reservation was active, stock already decremented — nothing more to do
              } else {
                // No cartSessionId (legacy order) — deduct stock via the same safe path
                await safelyDecrementStock(item.product.id, item.quantity, order.orderNumber);
              }
            } catch (stockError) {
              console.error(
                `Stock adjustment failed for order ${order.orderNumber}, product ${item.product.id}:`,
                stockError
              );
            }
          }

          // Create affiliate conversion if order has an affiliate code — isolated so a
          // failure here can't block the promo update or confirmation email below.
          try {
            if ((order as any).affiliateCode) {
              const affiliate = await prisma.affiliate.findUnique({
                where: { affiliateCode: (order as any).affiliateCode },
                select: { id: true, status: true },
              });
              if (affiliate && affiliate.status === 'active') {
                const COMMISSION_RATE = 0.05;
                await prisma.affiliateConversion.upsert({
                  where: { orderId: order.id },
                  update: {},
                  create: {
                    affiliateId: affiliate.id,
                    orderId: order.id,
                    orderValue: order.total,
                    commissionAmount: parseFloat((order.total * COMMISSION_RATE).toFixed(2)),
                    status: 'pending',
                  },
                });
              }
            }
          } catch (affiliateError) {
            console.error(`Affiliate conversion failed for order ${order.orderNumber}:`, affiliateError);
          }

          // Increment promo usage only after payment is confirmed, not at checkout-session
          // creation time, so abandoned checkouts don't inflate timesUsed. Isolated for the
          // same reason as above.
          try {
            if ((order as any).promoCode) {
              const used = await prisma.promoCode.update({
                where: { code: (order as any).promoCode },
                data: { timesUsed: { increment: 1 } },
                select: { code: true, timesUsed: true, usageLimitTotal: true, discountType: true, discountValue: true },
              });
              // Two checkouts can both pass validation before either is paid. For a
              // single-use code (a gift card, a loyalty code) that means it was redeemed twice.
              if (used.usageLimitTotal !== null && used.timesUsed > used.usageLimitTotal) {
                await sendInternalAlert(
                  `[KOD] ${used.code} iskorišten ${used.timesUsed}× (limit ${used.usageLimitTotal})`,
                  `Kod ${used.code} (${used.discountType} ${used.discountValue}) je iskorišten ${used.timesUsed} puta, a ograničen je na ${used.usageLimitTotal}. Zadnja narudžba: ${order.orderNumber} (${order.customerEmail}, ukupno €${order.total.toFixed(2)}).`
                );
              }
            }
          } catch (promoError) {
            console.error(`Promo usage update failed for order ${order.orderNumber}:`, promoError);
          }

          // Gift cards: one code per card, saved on the order and sent in the email below.
          // A failure here must not stop the email; the shop is alerted to send codes by hand.
          let extraItems = parseExtraItems(order.extraItems);
          if (extraItems.some((line) => line.type === 'giftcard')) {
            try {
              extraItems = await issueGiftCardCodes(extraItems, order.paidAt ?? new Date());
              await prisma.order.update({
                where: { id: order.id },
                data: { extraItems: JSON.stringify(extraItems) },
              });
            } catch (giftCardError) {
              console.error(`Gift card codes failed for order ${order.orderNumber}:`, giftCardError);
              const message = giftCardError instanceof Error ? giftCardError.message : String(giftCardError);
              await sendInternalAlert(
                `[POKLON BON] kodovi nisu izrađeni za #${order.orderNumber}`,
                `Narudžba ${order.orderNumber} (${order.customerEmail}) je plaćena, ali kodovi poklon bona nisu izrađeni: ${message}. Izradi ih ručno i pošalji kupcu.`
              );
            }
          }

          const deliveryMethod = (order as any).shippingMethod;
          const boxnowLockerId = (order as any).boxnowLockerId;
          const language = (session.metadata?.language === 'en') ? 'en' : 'hr';

          if (deliveryMethod === 'boxnow' && boxnowLockerId && order.customerPhone) {
            try {
              console.log('Creating BoxNow delivery request for order:', order.orderNumber);
              const boxnowResult = await createBoxNowDeliveryRequest({
                orderNumber: order.orderNumber,
                customerName: order.customerName,
                customerEmail: order.customerEmail,
                customerPhone: order.customerPhone,
                lockerId: boxnowLockerId,
                invoiceValue: order.total.toFixed(2),
              });

              if (boxnowResult.parcels?.[0]?.id) {
                await prisma.order.update({
                  where: { id: order.id },
                  data: { boxnowParcelId: boxnowResult.parcels[0].id } as any,
                });
                console.log('BoxNow parcel created:', boxnowResult.parcels[0].id);
              }
            } catch (boxnowError) {
              console.error('BoxNow delivery request failed (non-fatal):', boxnowError);
            }
          }

          await sendOrderConfirmation({
            orderNumber: order.orderNumber,
            customerEmail: order.customerEmail,
            customerName: order.customerName,
            customerPhone: order.customerPhone,
            items,
            testerItem,
            // Paid testers, sets and gift cards (with their codes), and any free promo set.
            // They hold no stock, so the loop above never touches them.
            extraItems,
            total: order.total,
            subtotal: (order as any).subtotal,
            shippingCost: order.shippingCost,
            deliveryMethod: deliveryMethod || 'gls',
            boxnowLockerAddress: (order as any).boxnowLockerAddress,
            boxnowLockerName: (order as any).boxnowLockerName,
            shippingAddress: order.shippingAddress,
            shippingCity: (order as any).shippingCity,
            shippingZip: (order as any).shippingZip,
            promoCode: (order as any).promoCode,
            promoDiscount: (order as any).promoDiscount,
            paidAt: order.paidAt,
            language,
          });

          console.log('Order updated, reservations released, and email sent successfully');
        } catch (dbError) {
          console.error('Database update error:', dbError);
        }

        break;
      }

      case 'payment_intent.payment_failed': {
        const paymentIntent = event.data.object;
        console.log('Payment failed:', paymentIntent.id);

        try {
          // stripePaymentId is only written on checkout.session.completed (successful payment),
          // so matching by stripePaymentId here always returns 0 rows.  Instead, look up the
          // checkout session linked to this payment intent and match by stripeSessionId.
          // Note: in Stripe Checkout, this event fires on each card decline attempt; the user
          // may still retry with a different card within the same session.
          const sessions = await stripe.checkout.sessions.list({
            payment_intent: paymentIntent.id as string,
            limit: 1,
          });
          const linkedSession = sessions.data[0];
          if (linkedSession) {
            await prisma.order.updateMany({
              where: { stripeSessionId: linkedSession.id, paymentStatus: 'pending' },
              data: { paymentStatus: 'failed' },
            });
          }
        } catch (dbError) {
          console.error('Database update error:', dbError);
        }

        break;
      }

      case 'checkout.session.expired': {
        // Fired when a Stripe Checkout session is never completed (user abandoned, or the
        // session's expires_at was reached). Without this handler, orders for expired
        // sessions stay 'pending' forever.
        const session = event.data.object;
        console.log('Checkout session expired:', session.id);

        try {
          await prisma.order.updateMany({
            where: { stripeSessionId: session.id, paymentStatus: 'pending' },
            data: { paymentStatus: 'expired' },
          });

          // The CartReservation hold for this session is set (at checkout-session creation)
          // to expire at the same time as the Stripe session itself, so it's still present
          // right now — release it explicitly rather than waiting on opportunistic TTL
          // cleanup, so the stock becomes available to other shoppers immediately.
          // Only holds ending by this session's expiry (plus a minute of slack) are
          // released: if the customer started a newer checkout from the same cart, that
          // one has re-anchored the holds past this point and they must survive.
          const cartSessionId = session.metadata?.cartSessionId;
          if (cartSessionId) {
            await releaseCartReservations(cartSessionId, new Date((session.expires_at + 60) * 1000));
          }
        } catch (dbError) {
          console.error('Database update error:', dbError);
        }

        break;
      }

      default:
        console.log('Unhandled event type:', event.type);
    }

    return NextResponse.json({ received: true });
  } catch (error: any) {
    console.error('Webhook error:', error);
    return NextResponse.json(
      { error: error.message || 'Webhook error' },
      { status: 500 }
    );
  }
}
