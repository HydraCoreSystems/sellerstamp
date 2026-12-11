/**
 * In app purchase through expo-iap: the App Store on an iPhone, Google Play on Android. This is the only
 * file that touches it.
 *
 * It loads the library only on a platform that can sell. If the store cannot be reached,
 * the seller's count stays as it was and the paywall says so. The free app never waits on the store.
 */
import { AppState, Platform } from 'react-native';
import brand from '../core/brand.json';
import {
  LIFETIME_SKU,
  PLAN_ANNUAL,
  PLAN_MONTHLY,
  SUBSCRIPTION_SKUS,
  canSell,
  entitlementFrom,
  isEntitled,
  isPaid,
  plansFrom,
  ownedIds,
  readSavedEntitlement,
  skusFor,
  unacknowledged,
  type ActiveSub,
  type Entitlement,
  type OwnedPurchase,
  type PlanProduct,
} from '../core/entitlement';
import { baseOfferToken, classifyPurchaseError, purchaseRequest, type PlayOffer, type PurchaseOutcome } from '../core/purchase';
import { KEYS, loadJson } from './storage';

type Iap = typeof import('expo-iap');
let loaded: Iap | null = null;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const iap = (): Iap => (loaded ??= require('expo-iap') as Iap);

export const iapAvailable = (): boolean => canSell(Platform.OS);

/** What was last confirmed paid, so the count stays lifted with no signal. */
export function cachedEntitlement(): Entitlement {
  return readSavedEntitlement(loadJson<unknown>(KEYS.entitlement, null), Platform.OS);
}

export const cachedUnlimited = (now = Date.now()): boolean => iapAvailable() && isEntitled(cachedEntitlement(), now);

/** Asks the store what is active and what is owned outright. Throws when the store cannot be reached. */
async function ask(): Promise<Entitlement> {
  const lib = iap();
  // No connection is no answer. It must never read as "nothing is active".
  if (!(await lib.initConnection())) throw new Error('store not connected');
  const subs = (await lib.getActiveSubscriptions([...SUBSCRIPTION_SKUS])) as unknown as ActiveSub[];
  const purchases = await lib.getAvailablePurchases();
  for (const purchase of unacknowledged(purchases as unknown as (OwnedPurchase & (typeof purchases)[number])[])) {
    await lib.finishTransaction({ purchase, isConsumable: false }).catch(() => undefined);
  }
  const e = entitlementFrom(subs, ownedIds(purchases as unknown as OwnedPurchase[], Platform.OS), Date.now());
  return e;
}

/**
 * Opens the store connection, keeps the entitlement in step with it, and returns a function that closes
 * it. onChange gets each clear answer from the store, and nothing when the store cannot be reached.
 */
export function startIap(onChange: (e: Entitlement) => void): () => void {
  if (!iapAvailable()) return () => undefined;
  let live = true;
  const sync = () =>
    ask()
      .then((e) => live && onChange(e))
      .catch(() => undefined);

  const updated = iap().purchaseUpdatedListener((purchase) => {
    // A purchase only counts once it is finished. Finishing it is how the store knows it was delivered.
    // One still waiting for payment is left alone: Play does not allow finishing it yet.
    if (!isPaid(purchase as unknown as OwnedPurchase, Platform.OS)) {
      // Not paid yet. Say so, rather than leaving the seller with a silent screen.
      const state = (purchase as unknown as OwnedPurchase).purchaseState;
      outcomeListeners.forEach((l) => l(state === 'pending' ? 'pending' : 'declined'));
      return;
    }
    iap()
      .finishTransaction({ purchase, isConsumable: false })
      .catch(() => undefined)
      .then(sync);
  });
  const failed = iap().purchaseErrorListener((err) => {
    const outcome = classifyPurchaseError((err as { code?: string } | null)?.code);
    outcomeListeners.forEach((l) => l(outcome));
  });
  const awake = AppState.addEventListener('change', (s) => {
    if (s === 'active') sync();
  });
  iap()
    .initConnection()
    .then(sync)
    .catch(() => undefined);

  return () => {
    live = false;
    updated.remove();
    failed.remove();
    awake.remove();
    iap().endConnection().catch(() => undefined);
  };
}

const outcomeListeners = new Set<(o: PurchaseOutcome) => void>();

/** Hears how a purchase attempt ended when it did not succeed: canceled, declined, pending or already owned. */
export function onPurchaseOutcome(cb: (o: PurchaseOutcome) => void): () => void {
  outcomeListeners.add(cb);
  return () => void outcomeListeners.delete(cb);
}

/** The store sent nothing usable for a plan. The paywall treats it as a store failure with Try again. */
export class StoreProblem extends Error {}

export interface Plans {
  products: PlanProduct[];
}

/** The plans with the store's own prices. Throws when the store cannot be reached. */
export async function loadPlans(): Promise<Plans> {
  // Layout proof builds only: made with EXPO_PUBLIC_LAYOUT_PROOF=1 to photograph the paywall on an
  // emulator that has no store. The shipped build is made without it, and the bundle check fails if
  // this branch survives into it.
  if (process.env.EXPO_PUBLIC_LAYOUT_PROOF === '1') {
    return { products: [{ id: PLAN_ANNUAL, displayPrice: '$29.99' }, { id: PLAN_MONTHLY, displayPrice: '$4.99' }] };
  }
  const lib = iap();
  if (!(await lib.initConnection())) throw new StoreProblem('store not connected');
  const subs = ((await lib.fetchProducts({ skus: [...SUBSCRIPTION_SKUS], type: 'subs' })) ?? []) as unknown as PlanProduct[];
  const sold = skusFor(Platform.OS);
  // The one time product is only asked for where it is sold.
  const once = sold.includes(LIFETIME_SKU) ? (((await lib.fetchProducts({ skus: [LIFETIME_SKU], type: 'in-app' })) ?? []) as unknown as PlanProduct[]) : [];
  const plans = plansFrom([...subs, ...once], Platform.OS);
  if (!plans.ok) throw new StoreProblem(`store sent no plans (${plans.problem})`);
  return { products: plans.products };
}

/** The offer token Google Play wants for a plan, read fresh from the store because offers can change. */
async function playOfferToken(sku: string): Promise<string | null> {
  const subs = ((await iap().fetchProducts({ skus: [sku], type: 'subs' })) ?? []) as unknown as { id: string; subscriptionOffers?: PlayOffer[] | null }[];
  return baseOfferToken(subs.find((p) => p.id === sku)?.subscriptionOffers);
}

/** Google Play has no base offer for this plan right now, so it cannot be bought. */
export class NoOffer extends Error {}

/** Starts a purchase. The answer arrives through the listener started by startIap. */
export async function buy(sku: string): Promise<void> {
  const needsOffer = Platform.OS === 'android';
  const offerToken = needsOffer ? await playOfferToken(sku) : null;
  if (needsOffer && !offerToken) throw new NoOffer();
  await iap().requestPurchase(purchaseRequest(Platform.OS, sku, offerToken) as Parameters<Iap['requestPurchase']>[0]);
}

/** Asks the store to bring back earlier purchases, then checks. Returns what is now active. */
export async function restore(): Promise<Entitlement> {
  await iap().restorePurchases();
  return ask();
}

/** Opens the store's page for managing or cancelling a subscription. Google Play needs the app's package. */
export async function manage(): Promise<void> {
  await iap().deepLinkToSubscriptions({ packageNameAndroid: brand.androidPackage });
}
