import { describe, expect, it } from 'vitest';
import { paywallTerms, termsUrl } from '../src/core/copy';
import { PLAN_ANNUAL, PLAN_LIFETIME, PLAN_MONTHLY, entitlementFrom, ownedIds, unacknowledged, type ActiveSub } from '../src/core/entitlement';
import { baseOfferToken, purchaseRequest } from '../src/core/purchase';

const NOW = Date.parse('2026-12-05T12:00:00Z');
const DAY = 86_400_000;

describe('the purchase request for each store', () => {
  it('sends Google a plan with its offer token', () => {
    for (const sku of [PLAN_MONTHLY, PLAN_ANNUAL]) {
      expect(purchaseRequest('android', sku, 'token')).toEqual({
        type: 'subs',
        request: { google: { skus: [sku], subscriptionOffers: [{ sku, offerToken: 'token' }] } },
      });
    }
  });

  it('sends Google the lifetime unlock as a one time purchase with no offer', () => {
    expect(purchaseRequest('android', PLAN_LIFETIME)).toEqual({ type: 'in-app', request: { google: { skus: [PLAN_LIFETIME] } } });
  });

  it('sends Apple the same request it always has', () => {
    expect(purchaseRequest('ios', PLAN_MONTHLY)).toEqual({ type: 'subs', request: { apple: { sku: PLAN_MONTHLY } } });
    expect(purchaseRequest('ios', PLAN_LIFETIME)).toEqual({ type: 'in-app', request: { apple: { sku: PLAN_LIFETIME } } });
  });

  it('refuses a Google plan with no offer token', () => {
    expect(() => purchaseRequest('android', PLAN_ANNUAL, null)).toThrow();
  });

  it('picks the base plan over a trial or discount offer', () => {
    const offers = [
      { id: 'freetrial', basePlanIdAndroid: 'yearly', offerTokenAndroid: 'trial' },
      { id: 'yearly', basePlanIdAndroid: 'yearly', offerTokenAndroid: 'base' },
    ];
    expect(baseOfferToken(offers)).toBe('base');
    expect(baseOfferToken([offers[0]])).toBe('trial');
    expect(baseOfferToken([])).toBeNull();
    expect(baseOfferToken(undefined)).toBeNull();
  });
});

describe('reading a Google Play answer', () => {
  // The fields expo-iap 6.4.1 sends for an active Play subscription. There is no end date in it.
  const sub: ActiveSub & Record<string, unknown> = {
    productId: PLAN_MONTHLY,
    isActive: true,
    autoRenewingAndroid: true,
    basePlanIdAndroid: 'monthly',
    currentPlanId: 'monthly',
    purchaseToken: 'abc',
    purchaseTokenAndroid: 'abc',
    transactionDate: NOW - 20 * DAY,
    transactionId: 'GPA.0000',
  };

  it('counts an active plan for a day from the last time Play was asked', () => {
    expect(entitlementFrom([sub], [], NOW)).toEqual({ until: NOW + DAY, lifetime: false });
    expect(entitlementFrom([{ ...sub, expirationDateIOS: null }], [], NOW)).toEqual({ until: NOW + DAY, lifetime: false });
  });

  it('ends the plan once Play lists nothing', () => {
    expect(entitlementFrom([], [], NOW)).toEqual({ until: null, lifetime: false });
  });

  it('counts the lifetime unlock only once it is paid for', () => {
    expect(entitlementFrom([], ownedIds([{ productId: PLAN_LIFETIME, purchaseState: 'purchased' }]), NOW).lifetime).toBe(true);
    expect(entitlementFrom([], ownedIds([{ productId: PLAN_LIFETIME, purchaseState: 'pending' }]), NOW).lifetime).toBe(false);
  });

  it('finds the paid purchases Play has not been told about, and nothing from Apple', () => {
    const waiting = { productId: PLAN_LIFETIME, purchaseState: 'purchased', isAcknowledgedAndroid: false };
    expect(
      unacknowledged([
        waiting,
        { productId: PLAN_ANNUAL, purchaseState: 'purchased', isAcknowledgedAndroid: true },
        { productId: PLAN_MONTHLY, purchaseState: 'pending', isAcknowledgedAndroid: false },
        { productId: 'com.someone.else', purchaseState: 'purchased', isAcknowledgedAndroid: false },
        { productId: PLAN_MONTHLY, purchaseState: 'purchased' },
      ]),
    ).toEqual([waiting]);
  });
});

describe('the store wording', () => {
  it('names the store the seller pays through', () => {
    expect(paywallTerms('ios')[0]).toBe('Payment is charged to your Apple Account at confirmation of purchase.');
    expect(paywallTerms('ios')[3]).toBe('Manage or cancel any time in your Apple Account settings.');
    expect(paywallTerms('android')[0]).toBe('Payment is charged to your Google Play account at confirmation of purchase.');
    expect(paywallTerms('android')[3]).toBe('Manage or cancel any time in your Google Play account settings.');
    expect(paywallTerms('android').join(' ')).not.toMatch(/Apple/);
    expect(paywallTerms('android').slice(1, 3)).toEqual(paywallTerms('ios').slice(1, 3));
  });

  it('sends each platform to its own store terms', () => {
    expect(termsUrl('ios')).toBe('https://www.apple.com/legal/internet-services/itunes/dev/stdeula/');
    expect(termsUrl('android')).toBe('https://play.google.com/about/play-terms/');
  });
});
