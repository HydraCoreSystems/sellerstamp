import { File } from 'expo-file-system';
import { hasUnsaved, maybeSaved, newLedger, reconcile, restoreLedger, unsavedCopies, type Ledger } from '../core/ledger';
import type { Counter } from '../core/counter';
import { newId } from './id';
import { getSession, restoreSession, startRun } from './session';
import { KEYS, loadJson, removeJson, saveJson } from './storage';
import { stampedDir } from './stampPhoto';
import type { StampDesign } from '../core/design';
import type { SellerProfile } from '../core/profile';
import { sourcesDir } from './sources';

const exists = (uri: string): boolean => {
  try {
    return new File(uri).exists;
  } catch {
    return false;
  }
};

let booted: Ledger | null | undefined;

/** Reads the saved batch once at start, puts it back in the session, and removes stamped files nothing refers to. */
export function bootLedger(): Ledger | null {
  if (booted !== undefined) return booted;
  const l = restoreLedger(loadJson<unknown>(KEYS.ledger, null), exists);
  booted = l;
  if (l) restoreSession(l);
  sweepOrphans(l);
  return l;
}

export const countAfterBoot = (c: Counter): Counter => reconcile(c, bootLedger());

function sweepOld(dir: ReturnType<typeof stampedDir>, keep: Set<string | null>): void {
  try {
    if (!dir.exists) return;
    const old = Date.now() - 3 * 86_400_000;
    for (const f of dir.list()) if (f instanceof File && !keep.has(f.uri) && typeof f.modificationTime === 'number' && f.modificationTime < old) f.delete();
  } catch {
    // A stray file that will not go is harmless.
  }
}

function sweepOrphans(l: Ledger | null): void {
  try {
    const dir = stampedDir();
    sweepOld(sourcesDir(), new Set());
    if (!dir.exists) return;
    const keep = new Set((l?.items ?? []).map((x) => x.outputUri).filter(Boolean));
    // Only copies older than three days that no record refers to. A copy whose ledger write failed is kept
    // for now, so a stamp the seller can still use is never swept away on the next start.
    const old = Date.now() - 3 * 86_400_000;
    for (const f of dir.list()) if (f instanceof File && !keep.has(f.uri) && typeof f.modificationTime === 'number' && f.modificationTime < old) f.delete();
  } catch {
    // A stray file that will not go is harmless.
  }
}

/** The ledger as the session holds it now. */
export function currentLedger(): Ledger | null {
  const s = getSession();
  if (!s.runId || !s.design || s.items.length === 0) return null;
  return { v: 1, runId: s.runId, design: s.design, profile: s.profile ?? undefined, adjusts: s.adjusts, items: s.items, savedUris: s.savedUris, saving: s.saving, startedAt: s.startedAt };
}

export const persistLedger = (l: Ledger | null = currentLedger()): boolean => (l ? saveJson(KEYS.ledger, l) : true);

/** Whether stamped photos would be lost by leaving or replacing this batch. */
export const sessionHasUnsaved = (): boolean => hasUnsaved(currentLedger());
export const sessionMaybeSaved = (): string[] => maybeSaved(currentLedger());
export const sessionUnsavedCount = (): number => unsavedCopies(currentLedger()).length;

/** Begins a new run from the photos in the session with this design. Old rows never carry over. */
export function beginRun(design: StampDesign, profile: SellerProfile): Ledger | null {
  const s = getSession();
  if (s.photos.length === 0) return null;
  return startRun(design, profile, newId());
}

/** Throws the saved batch away: its stamped copies and its record. Photos already in the camera roll stay there. */
export function discardRun(): boolean {
  try {
    const dir = stampedDir();
    if (dir.exists) for (const f of dir.list()) if (f instanceof File) f.delete();
    const src = sourcesDir();
    if (src.exists) for (const f of src.list()) if (f instanceof File) f.delete();
  } catch {
    // See sweepOrphans.
  }
  return removeJson(KEYS.ledger);
}

export { newLedger };
