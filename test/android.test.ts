import { describe, expect, it } from 'vitest';
import brand from '../src/core/brand.json';
import { PAYWALL, STYLE_NAMES, allCopy, paywallBody, paywallTerms, paywallTitle, termsUrl } from '../src/core/copy';
import { FREE_STAMPS } from '../src/core/counter';
import { PLAN_ANNUAL, PLAN_LIFETIME, PLAN_MONTHLY, entitlementFrom, ownedIds, skusFor, unacknowledged, type ActiveSub } from '../src/core/entitlement';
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

  it('sells the monthly and yearly plans on Google Play and no lifetime product', () => {
    expect(skusFor('android')).toEqual([PLAN_MONTHLY, PLAN_ANNUAL]);
    expect(skusFor('ios')).toEqual([PLAN_MONTHLY, PLAN_ANNUAL, PLAN_LIFETIME]);
    expect(() => purchaseRequest('android', PLAN_LIFETIME)).toThrow();
    expect(() => purchaseRequest('android', PLAN_LIFETIME, 'token')).toThrow();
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
    // Only the matched base offer is ever bought. A lone trial is not a fallback.
    expect(baseOfferToken([offers[0]])).toBeNull();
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

  it('keeps an active plan open until Play clearly says it is not active', () => {
    expect(entitlementFrom([sub], [], NOW)).toEqual({ until: null, lifetime: false, open: true, verifiedAt: NOW });
    expect(entitlementFrom([{ ...sub, expirationDateIOS: null }], [], NOW)).toEqual({ until: null, lifetime: false, open: true, verifiedAt: NOW });
  });

  it('ends the plan once Play lists nothing', () => {
    expect(entitlementFrom([], [], NOW)).toEqual({ until: null, lifetime: false, open: false, verifiedAt: NOW });
  });

  it('never grants a lifetime unlock on Android, and on an iPhone only once it is paid for', () => {
    const paid = [{ productId: PLAN_LIFETIME, purchaseState: 'purchased' }];
    expect(entitlementFrom([], ownedIds(paid, 'android'), NOW).lifetime).toBe(false);
    expect(entitlementFrom([], ownedIds(paid, 'ios'), NOW).lifetime).toBe(true);
    expect(entitlementFrom([], ownedIds([{ productId: PLAN_LIFETIME, purchaseState: 'pending' }], 'ios'), NOW).lifetime).toBe(false);
  });

  it('finds the paid purchases Play has not been told about, and nothing from Apple', () => {
    const waiting = { productId: PLAN_ANNUAL, purchaseState: 'purchased', isAcknowledgedAndroid: false };
    expect(
      unacknowledged([
        waiting,
        { productId: PLAN_ANNUAL, purchaseState: 'purchased', isAcknowledgedAndroid: true },
        { productId: PLAN_LIFETIME, purchaseState: 'purchased', isAcknowledgedAndroid: false },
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
  });

  it('offers no one time purchase on Android', () => {
    expect(paywallBody('ios')).toBe(PAYWALL.body);
    expect(paywallBody('android')).toBe('Your first 30 stamps were free. Keep stamping with a plan. Everything else stays the same.');
    expect(paywallBody('android')).not.toMatch(/once|lifetime/i);
  });

  it('sends each platform to its own store terms', () => {
    expect(termsUrl('ios')).toBe('https://www.apple.com/legal/internet-services/itunes/dev/stdeula/');
    expect(termsUrl('android')).toBe('https://play.google.com/about/play-terms/');
  });
});

describe('the renewal lines under the paywall', () => {
  it('describes how Google Play renews, with no Apple rule', () => {
    expect(paywallTerms('android')).toEqual([
      'Payment is charged to your Google Play account at confirmation of purchase.',
      'A subscription renews automatically until you cancel it. Cancel before your next billing period starts to avoid the next charge.',
      'Your account is charged for renewal at the start of each billing period.',
      'Manage or cancel any time in your Google Play account settings.',
    ]);
    expect(paywallTerms('android').join(' ')).not.toMatch(/24 hours|Apple/);
  });

  it('keeps the Apple lines on iPhone', () => {
    expect(paywallTerms('ios').slice(1, 3)).toEqual([
      'A subscription renews automatically unless it is turned off at least 24 hours before the end of the current period.',
      'Your account is charged for renewal within 24 hours before the end of the current period.',
    ]);
  });
});

describe('what Android shows a seller (retention brief, wave 1)', () => {
  const all = allCopy().join('\n');

  it('names no number of styles, and the app has exactly the seven it lists', () => {
    expect(Object.keys(STYLE_NAMES)).toHaveLength(7);
    expect(all).not.toMatch(/\b(six|seven|five|eight|\d+)\s+(stamp\s+)?styles\b/i);
  });

  it('calls the free stamps used only when none are left', () => {
    expect(paywallTitle(0)).toBe('You have used your free stamps');
    expect(paywallTitle(1)).toBe('Choose a plan');
    expect(paywallTitle(30)).toBe('Choose a plan');
  });

  it('keeps every Android paywall line free of Apple, lifetime and one time words', () => {
    const lines = [paywallBody('android'), ...paywallTerms('android'), PAYWALL.everything, PAYWALL.kept, paywallTitle(0), paywallTitle(30)].join('\n');
    expect(lines).not.toMatch(/apple|app store|lifetime|buy it once|pay once|24 hours/i);
    expect(lines).toMatch(/Google Play/);
  });

  it('keeps the Android package apart from the iOS bundle id and the product ids', () => {
    expect(brand.androidPackage).toBe('com.gatheringmoss.sellersealapp');
    expect(brand.bundleId).toBe('com.gatheringmoss.sellerseal');
    expect(PLAN_MONTHLY).toBe('com.gatheringmoss.sellerseal.monthly');
    expect(PLAN_ANNUAL).toBe('com.gatheringmoss.sellerseal.annual');
    expect(skusFor('android')).toEqual([PLAN_MONTHLY, PLAN_ANNUAL]);
  });

  it('has a privacy link to show on Settings and on the paywall', () => {
    expect(brand.privacyUrl).toMatch(/^https:\/\/gatheringmoss\.shop\/pages\/sellerseal-privacy-policy$/);
  });

  it('keeps the free count at 30', () => {
    expect(FREE_STAMPS).toBe(30);
  });
});
