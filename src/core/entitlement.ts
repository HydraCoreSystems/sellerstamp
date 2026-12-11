/**
 * What the seller has paid for. Plain logic with no native code, tested without a phone.
 *
 * Three ways to lift the free stamp count: a monthly plan, a yearly plan, or a lifetime unlock bought
 * once. Nothing else changes with payment: every style, setting and save works in the free app.
 *
 * Prices live on the store's side and are shown from the store's own answer, never typed in here.
 */

// Full literals on purpose: the finished-bundle verify gate greps the Hermes bytecode for the
// exact store product ids. A runtime prefix join never appears in the bundle as a full id.
export const PLAN_MONTHLY = 'com.gatheringmoss.sellerseal.monthly';
export const PLAN_ANNUAL = 'com.gatheringmoss.sellerseal.annual';
export const PLAN_LIFETIME = 'com.gatheringmoss.sellerseal.lifetime';

export const SUBSCRIPTION_SKUS = [PLAN_MONTHLY, PLAN_ANNUAL] as const;
export const LIFETIME_SKU = PLAN_LIFETIME;
export const ALL_SKUS = [PLAN_MONTHLY, PLAN_ANNUAL, PLAN_LIFETIME] as const;

/**
 * What each store sells. There is no lifetime product on Google Play (ruled December 5, 2026), so
 * Android asks for, shows, buys and honors the monthly and yearly plans only.
 */
export const skusFor = (platform: string): readonly string[] => (platform === 'android' ? SUBSCRIPTION_SKUS : ALL_SKUS);

/** What the app remembers, so the count stays lifted when the phone has no signal. */
export interface Entitlement {
  /** When the current paid period ends, in milliseconds. Null when there is no subscription. */
  until: number | null;
  /** True once the lifetime unlock has been bought. It never ends. */
  lifetime: boolean;
  /**
   * True when the store last said a plan is active but gave no end date, which is every Google Play plan.
   * Access then stays on until the store clearly says the plan is no longer active. It does not lapse
   * just because the phone has been offline for a while.
   */
  open?: boolean;
  /** When the store last gave a clear answer, in milliseconds. Null when it never has. */
  verifiedAt?: number | null;
}

export const NO_ENTITLEMENT: Entitlement = { until: null, lifetime: false, open: false, verifiedAt: null };

export function isEntitled(e: Entitlement | null | undefined, now: number): boolean {
  if (!e) return false;
  if (e.lifetime === true) return true;
  if (e.open === true) return true;
  return typeof e.until === 'number' && Number.isFinite(e.until) && e.until > now;
}

/** True when the entitlement rests on an active plan the store has not put an end date on. */
export const hasPlan = (e: Entitlement | null | undefined): boolean => !!e && !e.lifetime && (e.open === true || typeof e.until === 'number');

export function readEntitlement(raw: unknown): Entitlement {
  const r = (raw && typeof raw === 'object' ? raw : {}) as { until?: unknown; lifetime?: unknown; open?: unknown; verifiedAt?: unknown };
  return {
    until: typeof r.until === 'number' && Number.isFinite(r.until) ? r.until : null,
    lifetime: r.lifetime === true,
    open: r.open === true,
    verifiedAt: typeof r.verifiedAt === 'number' && Number.isFinite(r.verifiedAt) ? r.verifiedAt : null,
  };
}

/** The slice of the store's answer this app reads. */
export interface ActiveSub {
  productId: string;
  isActive: boolean;
  /** Sent by Apple only. Google Play reports no end date to the app, so this is absent on Android. */
  expirationDateIOS?: number | null;
}

/**
 * Works out the entitlement from a clear answer from the store: its active subscriptions and the products
 * the person owns outright. A plan with an end date counts until then. A plan with no date (every Google
 * Play plan) counts as open, and stays open until a later clear answer says it is not active. Call this
 * only with a real answer. A store that could not be reached gives no answer and changes nothing.
 */
export function entitlementFrom(subs: ActiveSub[], owned: string[], now: number): Entitlement {
  let until = 0;
  let open = false;
  for (const s of subs) {
    if (!s.isActive || !(SUBSCRIPTION_SKUS as readonly string[]).includes(s.productId)) continue;
    if (typeof s.expirationDateIOS === 'number' && s.expirationDateIOS > 0) until = Math.max(until, s.expirationDateIOS);
    else open = true;
  }
  return { until: until > now ? until : null, lifetime: owned.includes(LIFETIME_SKU), open, verifiedAt: now };
}

/** The slice of a store purchase this app reads. */
export interface OwnedPurchase {
  productId: string;
  purchaseState?: string | null;
  /** Google Play only. False until the app has told Play the purchase was delivered. */
  isAcknowledgedAndroid?: boolean | null;
}

/**
 * Only a purchase in the purchased state is paid for. On Google Play a pending, unknown or missing state
 * is not paid. Apple purchases keep the earlier rule (anything but pending), so an existing buyer on an
 * iPhone is never locked out by a state word this code does not know.
 */
export const isPaid = (p: OwnedPurchase, platform: string = 'android'): boolean =>
  platform === 'android' ? p.purchaseState === 'purchased' : p.purchaseState !== 'pending';

/** The products this store sells that the person owns and has paid for. */
export const ownedIds = (purchases: OwnedPurchase[], platform: string): string[] =>
  purchases.filter((p) => isPaid(p, platform) && skusFor(platform).includes(p.productId)).map((p) => p.productId);

/**
 * Paid purchases of ours that Google Play still waits to hear about. Play refunds a purchase that is not
 * acknowledged within three days, so these are finished again if the app closed before the first try.
 * Apple purchases never carry the field, so this is always empty on an iPhone.
 */
export const unacknowledged = <T extends OwnedPurchase>(purchases: T[]): T[] =>
  purchases.filter((p) => p.isAcknowledgedAndroid === false && isPaid(p, 'android') && skusFor('android').includes(p.productId));

/** The slice of a store product the paywall reads. */
export interface PlanProduct {
  id: string;
  displayPrice: string;
}

/** Plans in the order the paywall shows them: monthly, yearly, then lifetime where it is sold. Anything else the store sends is dropped, and a repeat is kept once. */
export function orderPlans<T extends { id: string }>(products: T[]): T[] {
  return (ALL_SKUS as readonly string[]).map((id) => products.find((p) => p.id === id)).filter((p): p is T => !!p);
}

export type PlansResult<T> = { ok: true; products: T[] } | { ok: false; problem: 'empty' | 'unpriced' };

/**
 * Turns the store's product list into the plans to show for one platform. An empty list, or a list with
 * nothing this app sells, is a store failure and not an empty paywall. A product with no price is not shown.
 */
export function plansFrom<T extends { id: string; displayPrice?: string | null }>(raw: T[] | null | undefined, platform: string): PlansResult<T & { displayPrice: string }> {
  const sold = skusFor(platform);
  const priced = (raw ?? []).filter((p) => sold.includes(p.id) && typeof p.displayPrice === 'string' && p.displayPrice.trim() !== '') as (T & { displayPrice: string })[];
  if (priced.length === 0) return { ok: false, problem: (raw ?? []).length === 0 ? 'empty' : 'unpriced' };
  return { ok: true, products: orderPlans(priced) };
}

/** What a plan costs, in words. */
export function planLine(p: PlanProduct): string {
  if (p.id === PLAN_ANNUAL) return `${p.displayPrice} a year`;
  if (p.id === PLAN_MONTHLY) return `${p.displayPrice} a month`;
  return `${p.displayPrice} once`;
}

/** Whether this build can sell at all: through the App Store on an iPhone, through Google Play on Android. */
export const canSell = (platform: string): boolean => platform === 'ios' || platform === 'android';

/**
 * Reads the saved entitlement the way this build wants it. A Google Play answer saved by an earlier build
 * has an end date of one day after it was asked and none of the newer fields. Play never gives an end date,
 * so that date was only a guess, and an existing buyer must not lose access offline because of it. Such an
 * answer is read as open until the store next answers clearly. An Apple answer keeps its real date.
 */
export function readSavedEntitlement(raw: unknown, platform: string): Entitlement {
  const e = readEntitlement(raw);
  const r = (raw && typeof raw === 'object' ? raw : {}) as { open?: unknown; verifiedAt?: unknown };
  const legacy = !('open' in r) && !('verifiedAt' in r);
  if (platform === 'android' && legacy && !e.lifetime && typeof e.until === 'number') return { ...e, until: null, open: true };
  return e;
}
