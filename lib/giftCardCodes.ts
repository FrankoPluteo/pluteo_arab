import { randomInt } from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { giftCardExpiry } from '@/lib/giftCards';
import type { ExtraOrderLine } from '@/lib/testers';

// No I, O, 0 or 1: too easy to confuse when a code is read off an email or a printout.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
// 32^8 ≈ 10^12 combinations: a gift card code is money, so far longer than a loyalty code.
const RANDOM_LENGTH = 8;
const PREFIX = 'BON';
const MAX_ATTEMPTS = 5;

export function generateGiftCardCodeString(): string {
  let code = PREFIX;
  for (let i = 0; i < RANDOM_LENGTH; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return code;
}

/**
 * One gift card's code: a fixed-amount PromoCode in the same table as every other code, so
 * the cart, /api/promo and checkout treat it like any other. Single use is
 * usageLimitTotal 1 (timesUsed rises once an order using it is paid, in the Stripe
 * webhook), and it stops working GIFT_CARD_VALID_MONTHS after the purchase.
 * usageLimitPerUser stays null: the person who redeems it is usually not the buyer.
 *
 * Uniqueness is decided by the database (PromoCode.code is unique); a code that is also an
 * affiliate code counts as a collision, as in lib/loyaltyCode.ts.
 */
export async function createGiftCardPromoCode(amount: number, now = new Date()) {
  const expiresAt = giftCardExpiry(now);

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const code = generateGiftCardCodeString();
    const affiliate = await prisma.affiliate.findUnique({ where: { affiliateCode: code }, select: { id: true } });
    if (affiliate) continue;

    try {
      await prisma.promoCode.create({
        data: {
          code,
          discountType: 'fixed',
          discountValue: amount,
          usageLimitTotal: 1,
          endsAt: expiresAt,
          createdAt: now,
        },
      });
      return { code, expiresAt: expiresAt.toISOString() };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') continue;
      throw error;
    }
  }

  throw new Error(`Could not generate a unique gift card code after ${MAX_ATTEMPTS} attempts`);
}

/**
 * Makes the codes for every gift card on a paid order (one per card, so quantity 2 gives two
 * codes) and returns the order's extra lines with the codes filled in. Lines that already
 * have their codes are left alone, so running it twice never makes extra codes.
 */
export async function issueGiftCardCodes(lines: ExtraOrderLine[], now = new Date()): Promise<ExtraOrderLine[]> {
  const result: ExtraOrderLine[] = [];
  for (const line of lines) {
    if (line.type !== 'giftcard' || !line.giftCard) {
      result.push(line);
      continue;
    }
    const codes = [...(line.giftCard.codes ?? [])];
    while (codes.length < line.quantity) {
      codes.push(await createGiftCardPromoCode(line.giftCard.amount, now));
    }
    result.push({ ...line, giftCard: { ...line.giftCard, codes } });
  }
  return result;
}
