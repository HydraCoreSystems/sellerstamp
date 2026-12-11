/**
 * The ledger: the batch the seller is working on, kept on the phone after every photo. A stamped copy
 * survives the app being killed, and the free count moves once per stamped photo, only after the copy is
 * safely recorded. Plain logic with no native code, tested without a phone.
 */
import type { PhotoAdjust } from './adjust';
import { countOnce, type Counter } from './counter';
import type { StampDesign } from './design';
import type { SellerProfile } from './profile';
import { runBatch, type BatchItem, type RunOptions } from './queue';

export interface Ledger {
  v: 1;
  runId: string;
  /** The design as it was when this run began. A retry uses it, so old rows never pose as a new design. */
  design: StampDesign;
  /** The seller's profile as it was when the run began, so a retry stamps the same words. Older records have none. */
  profile?: SellerProfile;
  adjusts: Record<string, PhotoAdjust>;
  items: BatchItem[];
  /** Stamped copies already placed in the camera roll. */
  savedUris: string[];
  /** The copy being placed in the camera roll right now. If the app dies then, the copy may or may not be there. */
  saving?: string | null;
  startedAt: number;
}

export const stampKey = (runId: string, itemId: string): string => `${runId}:${itemId}`;

export function newLedger(args: { runId: string; design: StampDesign; profile?: SellerProfile; adjusts: Record<string, PhotoAdjust>; items: BatchItem[]; now: number }): Ledger {
  return { v: 1, runId: args.runId, design: args.design, profile: args.profile, adjusts: args.adjusts, items: args.items, savedUris: [], startedAt: args.now };
}

const STATUSES = ['waiting', 'working', 'done', 'failed', 'blocked'];

/**
 * Reads a saved ledger after a restart. A photo that was being stamped goes back to waiting. A done photo
 * whose file is gone becomes failed, so the seller sees it and can stamp it again. Junk reads as no ledger.
 */
export function restoreLedger(raw: unknown, exists: (uri: string) => boolean): Ledger | null {
  const r = raw as Partial<Ledger> | null;
  if (!r || typeof r !== 'object' || r.v !== 1 || typeof r.runId !== 'string' || !r.design || !Array.isArray(r.items) || r.items.length === 0) return null;
  const items: BatchItem[] = [];
  for (const x of r.items) {
    if (!x || typeof x.id !== 'string' || typeof x.sourceUri !== 'string' || !STATUSES.includes(x.status)) return null;
    const out = typeof x.outputUri === 'string' ? x.outputUri : null;
    if (x.status === 'done' && !(out && exists(out))) items.push({ id: x.id, sourceUri: x.sourceUri, status: 'failed', outputUri: null, error: 'The stamped copy is gone. Stamp this photo again.' });
    else if (x.status === 'working') items.push({ id: x.id, sourceUri: x.sourceUri, status: 'waiting', outputUri: null, error: null });
    else items.push({ id: x.id, sourceUri: x.sourceUri, status: x.status, outputUri: out, error: typeof x.error === 'string' ? x.error : null });
  }
  const saved = Array.isArray(r.savedUris) ? r.savedUris.filter((u): u is string => typeof u === 'string') : [];
  return { v: 1, runId: r.runId, design: r.design, profile: r.profile && typeof r.profile === 'object' ? r.profile : undefined, saving: typeof r.saving === 'string' ? r.saving : null, adjusts: r.adjusts && typeof r.adjusts === 'object' ? r.adjusts : {}, items, savedUris: saved, startedAt: typeof r.startedAt === 'number' ? r.startedAt : 0 };
}

/** Counts every done photo in the ledger that the counter has not counted yet. Safe to run on every start. */
export function reconcile(counter: Counter, ledger: Ledger | null): Counter {
  if (!ledger) return counter;
  let c = counter;
  for (const x of ledger.items) if (x.status === 'done') c = countOnce(c, stampKey(ledger.runId, x.id));
  return c;
}

/** Stamped copies that are not in the camera roll yet. */
export const unsavedCopies = (l: Ledger | null): string[] =>
  l ? l.items.filter((x) => x.status === 'done' && x.outputUri && !l.savedUris.includes(x.outputUri)).map((x) => x.outputUri as string) : [];

/** Whether leaving or replacing this run would throw away stamped photos the seller has not saved. */
export const hasUnsaved = (l: Ledger | null): boolean => unsavedCopies(l).length > 0;

export interface LedgerPorts {
  /** Records the ledger. Returns false when the phone would not take the write. */
  save: (l: Ledger) => boolean;
  /** Counts a stamp by id and records the count. Returns false when the count could not be recorded. */
  count: (key: string) => boolean;
  onUpdate: (l: Ledger) => void;
  onStorageFailure?: () => void;
}

export interface LedgerRun {
  ledger: Ledger;
  ports: LedgerPorts;
  stamp: RunOptions['stamp'];
  allowance: number;
  shouldStop?: () => boolean;
  only?: string;
}

/**
 * Runs the photos still to do. After each photo the ledger is saved first, and only then is the stamp
 * counted, by id. If the app dies between the two, the next start counts it. If it dies mid photo, the
 * photo is simply waiting again and was never counted.
 */
export async function runLedger(run: LedgerRun): Promise<Ledger> {
  let ledger = run.ledger;
  const counted = new Set<string>();
  const update = (items: BatchItem[]) => {
    ledger = { ...ledger, items };
    const recorded = run.ports.save(ledger);
    if (!recorded) run.ports.onStorageFailure?.();
    else {
      // A stamp is counted only once the ledger holds it. If an earlier write failed, the next good write
      // records and counts everything done so far. Counting by id means a repeat changes nothing.
      for (const x of items) {
        if (x.status !== 'done' || counted.has(x.id)) continue;
        if (run.ports.count(stampKey(ledger.runId, x.id))) counted.add(x.id);
        else run.ports.onStorageFailure?.();
      }
    }
    run.ports.onUpdate(ledger);
  };
  const out = await runBatch({
    items: ledger.items,
    only: run.only,
    allowance: run.allowance,
    stamp: run.stamp,
    shouldStop: run.shouldStop,
    onUpdate: update,
    onStamped: () => undefined,
  });
  ledger = { ...ledger, items: out };
  return ledger;
}

export interface SaveCopiesPorts {
  /** Places one copy in the camera roll. */
  place: (uri: string) => Promise<'saved' | 'failed'>;
  /** Asks for permission to save. False when the phone said no. */
  allowed: () => Promise<{ granted: boolean; canAskAgain: boolean }>;
  /** Records the ledger. False when the phone refused the write. */
  persist: (l: Ledger) => boolean;
}

export interface SaveCopiesResult {
  ledger: Ledger;
  allowed: boolean;
  canAskAgain: boolean;
  failed: string[];
  storageFailed?: true;
}

/**
 * Puts the unsaved stamped copies in the camera roll, one at a time. Before each one the ledger notes which
 * copy is being placed, and right after it the copy is recorded as saved. Only a death in the instant between
 * the two leaves a copy that may already be in the camera roll, and the ledger then says which one, so the
 * screen can warn the seller instead of silently saving a duplicate.
 */
export async function saveCopies(ledger: Ledger, ports: SaveCopiesPorts): Promise<SaveCopiesResult> {
  const perm = await ports.allowed();
  if (!perm.granted) return { ledger, allowed: false, canAskAgain: perm.canAskAgain, failed: unsavedCopies(ledger) };
  let l = ledger;
  const failed: string[] = [];
  const pending = unsavedCopies(ledger);
  for (const [i, uri] of pending.entries()) {
    const placing = { ...l, saving: uri };
    if (!ports.persist(placing)) {
      return { ledger: l, allowed: true, canAskAgain: true, failed: [...failed, ...pending.slice(i)], storageFailed: true };
    }
    const r = await ports.place(uri);
    l = r === 'saved' ? { ...placing, savedUris: [...l.savedUris, uri], saving: null } : { ...placing, saving: null };
    if (r !== 'saved') failed.push(uri);
    if (!ports.persist(l)) {
      return { ledger: l, allowed: true, canAskAgain: true, failed: [...failed, ...pending.slice(i + 1)], storageFailed: true };
    }
  }
  // A retry after a refused completion write can have no photos left to place.
  if (pending.length === 0 && !ports.persist(l)) {
    return { ledger: l, allowed: true, canAskAgain: true, failed, storageFailed: true };
  }
  return { ledger: l, allowed: true, canAskAgain: true, failed };
}

/** Copies that may already be in the camera roll from before the app closed. */
export const maybeSaved = (l: Ledger | null): string[] => (l?.saving && !l.savedUris.includes(l.saving) ? [l.saving] : []);
