import { describe, expect, it } from 'vitest';
import {
  PLAN_ANNUAL,
  PLAN_LIFETIME,
  PLAN_MONTHLY,
  entitlementFrom,
  hasPlan,
  isEntitled,
  isPaid,
  ownedIds,
  plansFrom,
  readEntitlement,
  readSavedEntitlement,
  unacknowledged,
} from '../src/core/entitlement';
import { baseOfferToken, classifyPurchaseError, purchaseRequest } from '../src/core/purchase';

const NOW = Date.parse('2026-12-11T12:00:00Z');
const DAY = 86_400_000;
const playSub = { productId: PLAN_MONTHLY, isActive: true };

describe('paid access on Google Play with no signal', () => {
  it('stays on for weeks and months when Play cannot be reached', () => {
    const stored = readEntitlement(JSON.parse(JSON.stringify(entitlementFrom([playSub], [], NOW))));
    for (const days of [0, 1, 2, 8, 35, 120, 400]) expect(isEntitled(stored, NOW + days * DAY)).toBe(true);
  });

  it('is not moved by the phone clock being set forward or back', () => {
    const stored = entitlementFrom([playSub], [], NOW);
    expect(isEntitled(stored, NOW - 30 * DAY)).toBe(true);
    expect(isEntitled(stored, NOW + 3000 * DAY)).toBe(true);
  });

  it('is removed by a clear inactive answer, and only by one', () => {
    const clear = entitlementFrom([], [], NOW + 40 * DAY);
    expect(isEntitled(clear, NOW + 40 * DAY)).toBe(false);
    expect(clear.verifiedAt).toBe(NOW + 40 * DAY);
    expect(hasPlan(clear)).toBe(false);
  });

  it('keeps the last verified time so Settings can show it', () => {
    expect(entitlementFrom([playSub], [], NOW).verifiedAt).toBe(NOW);
    expect(readEntitlement({ until: null, lifetime: false, open: true, verifiedAt: NOW }).verifiedAt).toBe(NOW);
  });

  it('honors an older saved answer that has a date, so existing buyers are grandfathered', () => {
    const old = readEntitlement({ until: NOW + 6 * 3600_000, lifetime: false });
    expect(isEntitled(old, NOW)).toBe(true);
    expect(isEntitled(old, NOW + DAY)).toBe(false);
    expect(isEntitled(readEntitlement({ until: null, lifetime: true }), NOW + 900 * DAY)).toBe(true);
  });

  it('still ends a dated plan on its date', () => {
    const e = entitlementFrom([{ productId: PLAN_ANNUAL, isActive: true, expirationDateIOS: NOW + 10 * DAY }], [], NOW);
    expect(isEntitled(e, NOW + 9 * DAY)).toBe(true);
    expect(isEntitled(e, NOW + 11 * DAY)).toBe(false);
  });
});

describe('what counts as paid on Google Play', () => {
  const states = ['purchased', 'pending', 'unknown', undefined, null, ''];
  it('counts only the purchased state', () => {
    expect(states.map((s) => isPaid({ productId: PLAN_MONTHLY, purchaseState: s }, 'android'))).toEqual([true, false, false, false, false, false]);
  });
  it('owns nothing while pending, unknown or missing', () => {
    for (const s of ['pending', 'unknown', undefined]) expect(ownedIds([{ productId: PLAN_ANNUAL, purchaseState: s }], 'android')).toEqual([]);
    expect(ownedIds([{ productId: PLAN_ANNUAL, purchaseState: 'purchased' }], 'android')).toEqual([PLAN_ANNUAL]);
  });
  it('finishes only paid purchases, never an unknown one', () => {
    expect(unacknowledged([{ productId: PLAN_ANNUAL, purchaseState: 'unknown', isAcknowledgedAndroid: false }])).toEqual([]);
  });
  it('never sells or honors the lifetime product on Android', () => {
    expect(ownedIds([{ productId: PLAN_LIFETIME, purchaseState: 'purchased' }], 'android')).toEqual([]);
  });
});

describe('the product list from the store', () => {
  const annual = { id: PLAN_ANNUAL, displayPrice: '$1' };
  const monthly = { id: PLAN_MONTHLY, displayPrice: '$2' };
  it('treats an empty list as a store failure', () => {
    expect(plansFrom([], 'android')).toEqual({ ok: false, problem: 'empty' });
    expect(plansFrom(null, 'android')).toEqual({ ok: false, problem: 'empty' });
  });
  it('shows one product alone', () => {
    expect(plansFrom([monthly], 'android')).toEqual({ ok: true, products: [monthly] });
  });
  it('drops the wrong product and fails when nothing else is left', () => {
    expect(plansFrom([{ id: 'com.someone.else', displayPrice: '$9' }], 'android')).toEqual({ ok: false, problem: 'unpriced' });
    expect(plansFrom([{ id: PLAN_LIFETIME, displayPrice: '$9' }, monthly], 'android')).toEqual({ ok: true, products: [monthly] });
  });
  it('shows a duplicate once, monthly first', () => {
    const r = plansFrom([monthly, annual, { ...monthly }], 'android');
    expect(r.ok && r.products.map((p) => p.id)).toEqual([PLAN_MONTHLY, PLAN_ANNUAL]);
  });
  it('does not show a plan with no price from the store', () => {
    expect(plansFrom([{ id: PLAN_MONTHLY, displayPrice: '' }], 'android').ok).toBe(false);
    expect(plansFrom([{ id: PLAN_MONTHLY }], 'android').ok).toBe(false);
  });
});

describe('buying the right offer', () => {
  const base = { id: 'monthly', basePlanIdAndroid: 'monthly', offerTokenAndroid: 'BASE' };
  const trial = { id: 'trial', basePlanIdAndroid: 'monthly', offerTokenAndroid: 'TRIAL' };
  it('buys the base offer even when a trial is listed first', () => {
    expect(baseOfferToken([trial, base])).toBe('BASE');
  });
  it('refuses to buy when only a trial or a tokenless offer exists', () => {
    expect(baseOfferToken([trial])).toBeNull();
    expect(baseOfferToken([{ ...base, offerTokenAndroid: null }])).toBeNull();
    expect(() => purchaseRequest('android', PLAN_MONTHLY, null)).toThrow();
  });
  it('builds a Google request with that one token', () => {
    expect(purchaseRequest('android', PLAN_MONTHLY, 'BASE')).toEqual({
      type: 'subs',
      request: { google: { skus: [PLAN_MONTHLY], subscriptionOffers: [{ sku: PLAN_MONTHLY, offerToken: 'BASE' }] } },
    });
  });
});

describe('how a purchase attempt ends', () => {
  it('names canceled, declined, pending and already owned apart from a store failure', () => {
    expect(classifyPurchaseError('user-cancelled')).toBe('canceled');
    expect(classifyPurchaseError('deferred-payment')).toBe('pending');
    expect(classifyPurchaseError('pending')).toBe('pending');
    expect(classifyPurchaseError('already-owned')).toBe('owned');
    expect(classifyPurchaseError('purchase-error')).toBe('declined');
    expect(classifyPurchaseError('network-error')).toBe('store');
    expect(classifyPurchaseError(undefined)).toBe('store');
  });
});

describe('a saved answer from an earlier build', () => {
  const legacy = { until: NOW + 3600_000, lifetime: false };
  it('does not expire a Google Play buyer offline because of the old one day guess', () => {
    const e = readSavedEntitlement(legacy, 'android');
    expect(isEntitled(e, NOW + 30 * DAY)).toBe(true);
    expect(e.open).toBe(true);
  });
  it('keeps a real Apple end date', () => {
    const e = readSavedEntitlement(legacy, 'ios');
    expect(isEntitled(e, NOW + 30 * DAY)).toBe(false);
  });
  it('leaves a new style answer alone, so a clear inactive answer still ends access', () => {
    const e = readSavedEntitlement({ until: null, lifetime: false, open: false, verifiedAt: NOW }, 'android');
    expect(isEntitled(e, NOW)).toBe(false);
  });
  it('keeps lifetime and an empty cache as they were', () => {
    expect(isEntitled(readSavedEntitlement({ until: null, lifetime: true }, 'android'), NOW)).toBe(true);
    expect(isEntitled(readSavedEntitlement(null, 'android'), NOW)).toBe(false);
  });
});
