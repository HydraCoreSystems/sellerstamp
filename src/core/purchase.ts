/**
 * The shape of a purchase request for each store. Plain logic with no native code, tested without a phone.
 * Fields follow expo-iap 6.4.1: Apple takes one sku, Google takes a list of skus, and a Google
 * subscription also needs the offer token of the plan being bought.
 */
import { LIFETIME_SKU, skusFor } from './entitlement';

/** The slice of a Google Play subscription offer this app reads. */
export interface PlayOffer {
  id: string;
  basePlanIdAndroid?: string | null;
  offerTokenAndroid?: string | null;
}

/**
 * The token of the plan's own base price. In expo-iap the base plan is the offer whose id is the base
 * plan id. Trials and discounts carry their own offer id, and the paywall shows the base price, so the
 * base plan is the one to buy. Null when Play sent no matching base offer, and then the plan cannot be bought.
 */
export function baseOfferToken(offers: PlayOffer[] | null | undefined): string | null {
  const usable = (offers ?? []).filter((o) => !!o.offerTokenAndroid);
  // Only the plan's own base offer is bought. A trial or discount offer is never picked by default,
  // because the screen sells the base price.
  const base = usable.find((o) => o.id === o.basePlanIdAndroid);
  return base?.offerTokenAndroid ?? null;
}

export type PurchaseRequest =
  | { type: 'in-app'; request: { apple: { sku: string } } }
  | { type: 'subs'; request: { apple: { sku: string } } | { google: { skus: string[]; subscriptionOffers: { sku: string; offerToken: string }[] } } };

/**
 * What to hand to requestPurchase. Throws for a product Google Play does not sell here, and for a
 * Google plan with no offer token, which Play would refuse.
 */
export function purchaseRequest(platform: string, sku: string, offerToken?: string | null): PurchaseRequest {
  if (platform !== 'android') return { type: sku === LIFETIME_SKU ? 'in-app' : 'subs', request: { apple: { sku } } };
  if (!skusFor(platform).includes(sku)) throw new Error('Google Play does not sell this product');
  if (!offerToken) throw new Error('Google Play sent no offer for this plan');
  return { type: 'subs', request: { google: { skus: [sku], subscriptionOffers: [{ sku, offerToken }] } } };
}

/** What a purchase error from the store means to the seller. None of these is a store failure except `store`. */
export type PurchaseOutcome = 'canceled' | 'declined' | 'pending' | 'owned' | 'unconfirmed' | 'store';

export function classifyPurchaseError(code: string | null | undefined): PurchaseOutcome {
  switch (code) {
    case 'user-cancelled':
      return 'canceled';
    case 'deferred-payment':
    case 'pending':
      return 'pending';
    case 'already-owned':
      return 'owned';
    case 'purchase-error':
    case 'item-unavailable':
    case 'user-error':
      return 'declined';
    default:
      return 'store';
  }
}

/** A purchase update that is not in the paid state. Only a pending one is pending. Anything else is not confirmed, which is not the same as declined. */
export const unpaidOutcome = (state: string | null | undefined): PurchaseOutcome => (state === 'pending' ? 'pending' : 'unconfirmed');
