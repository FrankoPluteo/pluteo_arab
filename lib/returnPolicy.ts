/**
 * The shop's return and withdrawal policy, in one place: the /povrat page, the /raskid
 * withdrawal function, checkout, the order confirmation email and the product JSON-LD all
 * read it from here, so they can't drift apart.
 *
 * Legal basis: Zakon o zaštiti potrošača (withdrawal from distance contracts, and čl. 81.a,
 * the online withdrawal function, added by NN 59/2026) and the Pravilnik on the withdrawal
 * notice, NN 105/2026.
 */
import { absoluteUrl } from '@/lib/urls';

/** Days the customer has to withdraw, counted from receiving the goods. */
export const WITHDRAWAL_DAYS = 14;

/** Days the customer has to send the goods back, counted from notifying the withdrawal. */
export const RETURN_SHIPPING_DAYS = 14;

/** The refund usually goes out within this many working days... */
export const REFUND_USUAL_WORKING_DAYS = 10;
/** ...and by law no later than this many days after the withdrawal notice arrives. */
export const REFUND_MAX_DAYS = 14;

/** The policy page. */
export const RETURNS_PATH = '/povrat';
/** The online withdrawal function (čl. 81.a ZZP). */
export const WITHDRAWAL_PATH = '/raskid';

/**
 * schema.org MerchantReturnPolicy for product offers: returns accepted from Croatia within
 * 14 days, by mail, the customer pays the return postage (defective or wrong goods are an
 * exception the markup can't express; the page explains it).
 */
export function merchantReturnPolicyJsonLd() {
  return {
    '@type': 'MerchantReturnPolicy',
    applicableCountry: 'HR',
    returnPolicyCountry: 'HR',
    returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
    merchantReturnDays: WITHDRAWAL_DAYS,
    returnMethod: 'https://schema.org/ReturnByMail',
    returnFees: 'https://schema.org/ReturnFeesCustomerResponsibility',
    refundType: 'https://schema.org/FullRefund',
    merchantReturnLink: absoluteUrl(RETURNS_PATH),
  };
}
