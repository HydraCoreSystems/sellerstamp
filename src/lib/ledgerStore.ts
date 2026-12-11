import { File } from 'expo-file-system';
import { hasUnsaved, maybeSaved, newLedger, reconcile, restoreLedger, unsavedCopies, type Ledger } from '../core/ledger';
import type { Counter } from '../core/counter';
import { newId } from './id';
import { getSession, restoreSession, setSession } from './session';
import { KEYS, loadJson, removeJson, saveJson } from './storage';
import { stampedDir } from './stampPhoto';
import type { StampDesign } from '../core/design';
import type { SellerProfile } from '../core/profile';
import { startBatch } from '../core/queue';
import { durableSource, sourceFile, sourcesDir } from './sources';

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
  const items = l?.items ?? [];
  // Also retain vc6's per-item working copies, whose ledger still points to the picker URI.
  const sources = new Set(l?.items.flatMap((x) => [x.sourceUri, sourceFile(l.runId, x.id, x.sourceUri).uri]));
  sweepOld(sourcesDir(), sources);
  sweepOld(stampedDir(), new Set(items.map((x) => x.outputUri)));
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

/** Prepare and record every source before exposing the run to the batch screen. */
export async function beginRun(design: StampDesign, profile: SellerProfile): Promise<'ready' | 'source' | 'storage'> {
  const s = getSession();
  const runId = newId();
  let items;
  try {
    const photos = [];
    for (const photo of s.photos) {
      photos.push({ id: photo.id, uri: await durableSource(runId, photo.id, photo.uri) });
    }
    items = startBatch(photos);
  } catch {
    return 'source';
  }
  const ledger = newLedger({ runId, design, profile, adjusts: s.adjusts, items, now: Date.now() });
  if (!persistLedger(ledger)) return 'storage';
  setSession({ items, savedUris: [], runId, design, profile, saving: null, startedAt: ledger.startedAt });
  return 'ready';
}

/** Throws the saved batch away: its stamped copies and its record. Photos already in the camera roll stay there. */
export function discardRun(): boolean {
  if (!removeJson(KEYS.ledger)) return false;
  try {
    const dir = stampedDir();
    if (dir.exists) for (const f of dir.list()) if (f instanceof File) f.delete();
    const src = sourcesDir();
    if (src.exists) for (const f of src.list()) if (f instanceof File) f.delete();
  } catch {
    // See sweepOrphans.
  }
  return true;
}

export { newLedger };
