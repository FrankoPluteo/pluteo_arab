import { NextResponse, after } from 'next/server';
import { stripe } from '@/lib/stripe';
import { prisma } from '@/lib/prisma';
import { calculateShipping, isFreeShippingEligible, isCountryAllowed, ShippingMethod } from '@/lib/shipping';
import { AFFILIATE_DISCOUNT_RATE } from '@/lib/affiliateConfig';
import { CHECKOUT_HOLD_MINUTES, ensureCartReservations, parseCartLines } from '@/lib/cartReservation';
import { codeLookupCandidates, normalizeCode } from '@/lib/promoCode';
import { extraStripeLineItems, priceExtras } from '@/lib/testerData';
import { extraLinesTotal } from '@/lib/testers';
import { discountableSubtotal, EMAIL_DELIVERY, isGiftCardOnly } from '@/lib/giftCards';
import { freeSetLine } from '@/lib/freeSetPromoServer'; // FREE-SET-PROMO
import { unsubscribeContact } from '@/lib/resendContacts';
import { recordCheckout, reportSyncFailure } from '@/lib/subscribers';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { tester, customerInfo, promoCode: promoCodeInput, affiliateCode: affiliateCodeInput, cartSessionId, utm, language, analytics } = body;
    // Bottles. A cart of only testers or sets has none.
    const items: any[] = Array.isArray(body.items) ? body.items : [];

    const shippingMethod: ShippingMethod = customerInfo?.shippingMethod || 'gls';

    // Paid 5 ml testers and tester sets, priced from the database (lib/testerData.ts).
    const pricedExtras = await priceExtras(body.extras);
    if (pricedExtras.problems.length > 0) {
      return NextResponse.json(
        { error: pricedExtras.problems.join(' '), code: 'extras_unavailable' },
        { status: 409 }
      );
    }
    const extraLines = pricedExtras.lines;

    if (items.length === 0 && extraLines.length === 0) {
      return NextResponse.json({ error: 'No items in cart' }, { status: 400 });
    }

    // Only gift cards: the codes go out by email, so there is no delivery to choose or pay.
    const giftCardOnly = isGiftCardOnly(items.length, extraLines);

    if (!customerInfo?.email || !customerInfo?.name) {
      return NextResponse.json({ error: 'Customer information is required' }, { status: 400 });
    }

    if (!giftCardOnly && shippingMethod === 'boxnow') {
      if (!customerInfo.boxnowLockerId) {
        return NextResponse.json(
          { error: 'Please select a BOX NOW locker.' },
          { status: 400 }
        );
      }
      if (!customerInfo.phone) {
        return NextResponse.json(
          { error: 'Phone number is required for BOX NOW delivery.' },
          { status: 400 }
        );
      }
    }

    if (!giftCardOnly && shippingMethod === 'gls') {
      if (!isCountryAllowed(customerInfo.country)) {
        return NextResponse.json(
          { error: 'We currently only ship within Croatia.' },
          { status: 400 }
        );
      }
      if (!customerInfo.address || !customerInfo.city || !customerInfo.zip) {
        return NextResponse.json(
          { error: 'Complete shipping address is required for GLS delivery.' },
          { status: 400 }
        );
      }
    }

    // Fetch real product data from database
    const productIds = items.map((item: any) => item.product.id);
    const dbProducts = await prisma.product.findMany({
      where: { id: { in: productIds } },
      include: { brand: true },
    });

    const productMap = new Map<string, any>(dbProducts.map((p: any) => [p.id, p]));

    // Validate all products exist (and, without a cart session, check stock directly)
    for (const item of items) {
      const dbProduct = productMap.get(item.product.id);
      if (!dbProduct) {
        return NextResponse.json(
          { error: `Product "${item.product.name}" not found.` },
          { status: 400 }
        );
      }

      if (!cartSessionId && dbProduct.stock < item.quantity) {
        return NextResponse.json(
          { error: `"${dbProduct.name}" does not have enough stock.` },
          { status: 400 }
        );
      }
    }

    // Hold the cart's stock for the rest of the payment flow. Reservations are normally
    // kept alive only by cart activity (15 min from the last add/edit), which is too
    // short once the customer moves on to filling in shipping info, picking a BoxNow
    // locker, and paying on Stripe's hosted page — if that took longer than the hold,
    // the reservation would expire mid-payment, stock would be released back to other
    // shoppers, and a successful payment afterward would have nothing left to deduct
    // from. Re-anchoring the hold here, in lockstep with the Stripe session's own
    // expires_at below, keeps the two bounded together for the whole checkout attempt.
    // A hold that already lapsed is re-reserved silently while the stock is there; only
    // stock that is genuinely gone stops the checkout.
    const checkoutHoldExpiresAt = new Date(Date.now() + CHECKOUT_HOLD_MINUTES * 60 * 1000);
    // Testers and sets hold no stock, so a cart without bottles has nothing to reserve.
    if (cartSessionId && items.length > 0) {
      const lines = parseCartLines(
        items.map((item: { product: { id: string }; quantity: number }) => ({
          productId: item.product.id,
          quantity: item.quantity,
        }))
      );
      if (typeof cartSessionId !== 'string' || !lines) {
        return NextResponse.json({ error: 'Invalid cart' }, { status: 400 });
      }

      const unavailable = await ensureCartReservations(cartSessionId, lines, checkoutHoldExpiresAt);
      if (unavailable.length > 0) {
        const names = unavailable.map((line) => `"${productMap.get(line.productId)?.name}"`);
        return NextResponse.json(
          {
            error: `${names.join(', ')} is no longer available in the quantity in your cart.`,
            code: 'stock_unavailable',
            unavailable,
          },
          { status: 409 }
        );
      }
    }

    // Calculate subtotal using DB prices
    let subtotal = 0;
    const validatedItems = items.map((item: any) => {
      const dbProduct = productMap.get(item.product.id)!;
      const finalPrice = dbProduct.price - dbProduct.discountAmount;
      subtotal += finalPrice * item.quantity;
      return {
        product: {
          id: dbProduct.id,
          name: dbProduct.name,
          brand: { name: dbProduct.brand.name },
          size: dbProduct.size,
          price: dbProduct.price,
          discountAmount: dbProduct.discountAmount,
          concentration: dbProduct.concentration,
          images: dbProduct.images,
        },
        quantity: item.quantity,
        unitPrice: finalPrice,
      };
    });
    subtotal += extraLinesTotal(extraLines);
    // What codes, free shipping and promos are based on: gift cards never count.
    const discountable = discountableSubtotal(subtotal, extraLines);

    // Validate and append tester item (free, no reservation required). Nothing ships with
    // a gift-card-only order, so it gets none.
    let testerItem: any = null;
    if (tester?.product?.id && !giftCardOnly) {
      const dbTester = await prisma.product.findUnique({
        where: { id: tester.product.id },
        include: { brand: true },
      });
      if (dbTester) {
        testerItem = {
          product: {
            id: dbTester.id,
            name: dbTester.name,
            brand: { name: dbTester.brand.name },
            size: dbTester.size,
            price: dbTester.price,
            discountAmount: dbTester.discountAmount,
            concentration: dbTester.concentration,
            images: dbTester.images,
          },
          quantity: 1,
          unitPrice: 0,
          isTester: true,
        };
      }
    }

    // Validate promo code server-side
    let promoDiscount = 0;
    let validatedPromoCode: string | null = null;
    let promoFreeShipping = false;

    const promoCandidates = codeLookupCandidates(promoCodeInput);
    if (promoCandidates.length > 0) {
      const promo = await prisma.promoCode.findFirst({
        where: { code: { in: promoCandidates } },
      });

      const nowCheck = new Date();
      const isValid =
        promo &&
        promo.isActive &&
        (!promo.startsAt || nowCheck >= promo.startsAt) &&
        (!promo.endsAt || nowCheck <= promo.endsAt) &&
        (promo.usageLimitTotal === null || promo.timesUsed < promo.usageLimitTotal) &&
        discountable >= promo.minOrderValue;

      if (isValid && promo) {
        if (promo.usageLimitPerUser !== null) {
          const userUsageCount = await prisma.order.count({
            where: { customerEmail: customerInfo.email, promoCode: promo.code },
          });
          if (userUsageCount >= promo.usageLimitPerUser) {
            return NextResponse.json(
              { error: 'You have already used this promo code the maximum number of times.' },
              { status: 400 }
            );
          }
        }

        // Check product restriction
        if (promo.requiredProductNames.length > 0) {
          const cartProductNames = validatedItems.map((item: any) => item.product.name.toLowerCase());
          const hasRequired = promo.requiredProductNames.some((required) =>
            cartProductNames.includes(required.toLowerCase())
          );
          if (!hasRequired) {
            return NextResponse.json(
              { error: 'Promo code FIRST50 requires at least one eligible product in your cart.' },
              { status: 400 }
            );
          }
        }

        if (promo.discountType === 'percent') {
          promoDiscount = (discountable * promo.discountValue) / 100;
          if (promo.maxDiscountAmount !== null) {
            promoDiscount = Math.min(promoDiscount, promo.maxDiscountAmount);
          }
        } else {
          // Fixed amount, e.g. a gift card: never more than what it can come off.
          promoDiscount = promo.discountValue;
        }
        promoDiscount = parseFloat(Math.min(promoDiscount, discountable).toFixed(2));
        validatedPromoCode = promo.code;
        promoFreeShipping = promo.freeShipping;
      }
    }


    // Validate affiliate code if provided — also grants a 10% customer discount
    let validatedAffiliateCode: string | null = null;
    let affiliateDiscount = 0;
    const normalizedAffiliateCode = normalizeCode(affiliateCodeInput);
    if (normalizedAffiliateCode) {
      const affiliate = await prisma.affiliate.findUnique({
        where: { affiliateCode: normalizedAffiliateCode },
        select: { affiliateCode: true, status: true },
      });
      if (affiliate && affiliate.status === 'active') {
        validatedAffiliateCode = affiliate.affiliateCode;
        affiliateDiscount = parseFloat((discountable * AFFILIATE_DISCOUNT_RATE).toFixed(2));
      }
    }
    // A gift card code plus a partner code can't take the products below zero.
    affiliateDiscount = parseFloat(Math.max(0, Math.min(affiliateDiscount, discountable - promoDiscount)).toFixed(2));

    const baseShipping = calculateShipping(shippingMethod);
    const shippingCost =
      giftCardOnly || promoFreeShipping || isFreeShippingEligible(discountable, shippingMethod) ? 0 : baseShipping;
    const total = subtotal - promoDiscount - affiliateDiscount + shippingCost;

    // FREE-SET-PROMO: a free mystery set (0 €) with products worth 60 € or more.
    const freeSet = await freeSetLine(discountable); // FREE-SET-PROMO
    if (freeSet) extraLines.push(freeSet); // FREE-SET-PROMO

    const orderNumber = `PLA-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;

    const shippingAddress = giftCardOnly
      ? 'E-pošta (poklon bon)'
      : shippingMethod === 'boxnow'
        ? `BOX NOW: ${customerInfo.boxnowLockerAddress || customerInfo.boxnowLockerId}`
        : customerInfo.address;
    const shippingCity = giftCardOnly || shippingMethod === 'boxnow' ? '' : customerInfo.city;
    const shippingZip = giftCardOnly || shippingMethod === 'boxnow' ? '' : customerInfo.zip;
    const deliveryMethod = giftCardOnly ? EMAIL_DELIVERY : shippingMethod;

    const order = await prisma.order.create({
      data: {
        orderNumber,
        customerName: customerInfo.name,
        customerEmail: customerInfo.email,
        customerPhone: customerInfo.phone || null,
        shippingAddress,
        shippingCity,
        shippingZip,
        shippingCountry: 'HR',
        shippingMethod: deliveryMethod,
        boxnowLockerId: deliveryMethod === 'boxnow' ? customerInfo.boxnowLockerId : null,
        boxnowLockerAddress:
          deliveryMethod === 'boxnow' ? customerInfo.boxnowLockerAddress : null,
        items: JSON.stringify(validatedItems),
        testerItem: testerItem ? JSON.stringify(testerItem) : undefined,
        extraItems: extraLines.length > 0 ? JSON.stringify(extraLines) : undefined,
        subtotal,
        shippingCost,
        total,
        promoCode: validatedPromoCode,
        promoDiscount,
        affiliateCode: validatedAffiliateCode,
        newsletterOptOut: customerInfo.newsletterOptOut === true,
        paymentStatus: 'pending',
        orderStatus: 'processing',
        utmSource: utm?.utm_source || null,
        utmMedium: utm?.utm_medium || null,
        utmCampaign: utm?.utm_campaign || null,
        utmPromo: typeof utm?.promo === 'string' && utm.promo ? utm.promo.slice(0, 64) : null,
      } as any,
    });

    const lineItems: any[] = validatedItems.map((item: any) => ({
      price_data: {
        currency: 'eur',
        product_data: {
          name: `${item.product.brand.name} - ${item.product.name}`,
          description: `${item.product.concentration} - ${item.product.size}ml`,
        },
        unit_amount: Math.round(item.unitPrice * 100),
      },
      quantity: item.quantity,
    }));

    lineItems.push(...extraStripeLineItems(extraLines));

    if (testerItem) {
      lineItems.push({
        price_data: {
          currency: 'eur',
          product_data: {
            name: `[FREE TESTER] ${testerItem.product.brand.name} - ${testerItem.product.name}`,
            description: `${testerItem.product.concentration} - ${testerItem.product.size}ml`,
          },
          unit_amount: 0,
        },
        quantity: 1,
      });
    }

    if (shippingCost > 0) {
      const shippingLabel =
        shippingMethod === 'boxnow' ? 'BOX NOW Locker Delivery' : 'Shipping GLS (Croatia)';
      lineItems.push({
        price_data: {
          currency: 'eur',
          product_data: { name: shippingLabel },
          unit_amount: Math.round(shippingCost * 100),
        },
        quantity: 1,
      });
    }

    const sessionParams: any = {
      payment_method_types: ['card'],
      mode: 'payment',
      customer_email: customerInfo.email,
      line_items: lineItems,
      success_url: `${process.env.NEXT_PUBLIC_APP_URL}/order/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.NEXT_PUBLIC_APP_URL}/cart`,
      // Match the CartReservation hold above so an unpaid session and its stock hold
      // always expire together — see checkout.session.expired in the Stripe webhook.
      expires_at: Math.floor(checkoutHoldExpiresAt.getTime() / 1000),
      metadata: {
        orderId: order.id,
        orderNumber: order.orderNumber,
        cartSessionId: cartSessionId || '',
        language: language === 'en' ? 'en' : 'hr',
        // PostHog: the webhook sends `purchase` under this browser's ID, and only creates a
        // person profile when the buyer accepted analytics cookies.
        ph_distinct_id: typeof analytics?.distinctId === 'string' ? analytics.distinctId.slice(0, 200) : '',
        // The browser's PostHog session, so the purchase lands in the same session as the
        // visit that led to it (web analytics channels, session funnels, replay).
        ph_session_id: typeof analytics?.sessionId === 'string' ? analytics.sessionId.slice(0, 200) : '',
        analytics_consent: analytics?.consent === true ? '1' : '0',
      },
    };

    const totalDiscount = promoDiscount + affiliateDiscount;
    if (totalDiscount > 0) {
      const nameParts: string[] = [];
      if (validatedPromoCode) nameParts.push(`Promo: ${validatedPromoCode}`);
      if (validatedAffiliateCode) nameParts.push(`Affiliate: ${validatedAffiliateCode}`);
      const coupon = await stripe.coupons.create({
        amount_off: Math.round(totalDiscount * 100),
        currency: 'eur',
        duration: 'once',
        name: nameParts.join(' + '),
      });
      sessionParams.discounts = [{ coupon: coupon.id }];
    }

    const session = await stripe.checkout.sessions.create(sessionParams);

    await prisma.order.update({
      where: { id: order.id },
      data: { stripeSessionId: session.id },
    });

    // Bug 5 fix: timesUsed is now incremented in the Stripe webhook (checkout.session.completed)
    // after payment is confirmed, so abandoned checkouts no longer inflate the usage count.

    // Subscriber row: kept for the record, never a newsletter signup by itself. A failure
    // here must not fail a checkout whose order and Stripe session already exist.
    const checkoutOptOut = customerInfo.newsletterOptOut === true;
    try {
      await recordCheckout(customerInfo.email, checkoutOptOut);
    } catch (subscriberError) {
      console.error('[resend-sync] could not record the checkout email:', subscriberError);
    }
    // "I don't want offers" applies straight away, also to a popup subscriber who never
    // pays. Only an existing contact is touched; the webhook handles buyers on payment.
    if (checkoutOptOut) {
      after(async () => {
        try {
          await unsubscribeContact(customerInfo.email, { createIfMissing: false });
        } catch (error) {
          await reportSyncFailure('checkout opt-out', customerInfo.email, error);
        }
      });
    }

    return NextResponse.json({
      sessionId: session.id,
      url: session.url,
      orderNumber: order.orderNumber,
    });
  } catch (error: any) {
    console.error('Checkout error:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to create checkout session' },
      { status: 500 }
    );
  }
}
