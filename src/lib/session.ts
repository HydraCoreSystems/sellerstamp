import { useSyncExternalStore } from 'react';
import type { PhotoAdjust } from '../core/adjust';
import type { StampDesign } from '../core/design';
import type { SellerProfile } from '../core/profile';
import { newLedger, type Ledger } from '../core/ledger';
import { startBatch, type BatchItem } from '../core/queue';
import type { PickedPhoto } from './pick';
import { forgetReadableCopies } from './readable';

/**
 * The photos being worked on right now: picked, nudged, then stamped. Picked photos are the phone's own
 * files and stay where they are; nothing here is ever written back to them. Once a run starts, its
 * progress is also recorded by lib/ledgerStore so a stamped copy survives the app closing.
 */
export interface Session {
  photos: PickedPhoto[];
  /** Per photo nudges, by photo id. They never change the saved design. */
  adjusts: Record<string, PhotoAdjust>;
  items: BatchItem[];
  /** Stamped copies already placed in the camera roll, so a retry never saves one twice. */
  savedUris: string[];
  running: boolean;
  /** The run these items belong to, and the design it was started with. Null before a run starts. */
  runId: string | null;
  design: StampDesign | null;
  profile: SellerProfile | null;
  /** A copy that may already be in the camera roll from before the app closed. */
  saving: string | null;
  startedAt: number;
}

const EMPTY: Session = { photos: [], adjusts: {}, items: [], savedUris: [], running: false, runId: null, design: null, profile: null, saving: null, startedAt: 0 };

let state: Session = EMPTY;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const getSession = (): Session => state;

export function setSession(patch: Partial<Session>): void {
  state = { ...state, ...patch };
  emit();
}

export function startSession(photos: PickedPhoto[]): void {
  forgetReadableCopies();
  state = { ...EMPTY, photos };
  emit();
}

/** Starts a fresh run over the picked photos with this design. Earlier rows are replaced, never reused. */
export function startRun(design: StampDesign, profile: SellerProfile, runId: string): Ledger {
  const l = newLedger({ runId, design, profile, adjusts: state.adjusts, items: startBatch(state.photos.map((p) => ({ id: p.id, uri: p.uri }))), now: Date.now() });
  state = { ...state, items: l.items, savedUris: [], running: false, runId, design, profile, saving: null, startedAt: l.startedAt };
  emit();
  return l;
}

/** Puts a batch read from the phone's saved record back in the session after a restart. */
export function restoreSession(l: Ledger): void {
  state = { ...EMPTY, adjusts: l.adjusts, items: l.items, savedUris: l.savedUris, runId: l.runId, design: l.design, profile: l.profile ?? null, saving: l.saving ?? null, startedAt: l.startedAt };
  emit();
}

export function clearSession(): void {
  forgetReadableCopies();
  state = EMPTY;
  emit();
}

export function useSession(): Session {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => void listeners.delete(cb);
    },
    () => state,
  );
}
