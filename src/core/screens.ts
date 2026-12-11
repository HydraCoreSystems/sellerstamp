/**
 * The decisions the screens make, as plain functions, so the paths a seller can take through Studio, Home,
 * Batch and the paywall are tested without a phone. The screens only call these and draw the answer.
 */
import { MAX_DESIGNS } from './design';

/** Adding or copying a design at the limit shows a message instead of a silent no. */
export const designRoom = (count: number): 'ok' | 'limit' => (count >= MAX_DESIGNS ? 'limit' : 'ok');

/** Pressing Start in Studio. */
export function startDecision(s: { running: boolean; unsaved: number }): 'blocked' | 'begin' | 'ask' {
  if (s.running) return 'blocked';
  return s.unsaved > 0 ? 'ask' : 'begin';
}

/** Picking new photos on Home. */
export function pickDecision(s: { busy: boolean; running: boolean; unsaved: number }): 'wait' | 'ask' | 'go' {
  if (s.busy || s.running) return 'wait';
  return s.unsaved > 0 ? 'ask' : 'go';
}

/** Stamp another on the batch screen, or Throw away on Home. */
export const leaveDecision = (unsaved: number): 'leave' | 'ask' => (unsaved > 0 ? 'ask' : 'leave');

/** Whether the batch screen may be left right now. Never while a run is active. */
export const mayLeaveBatch = (running: boolean): boolean => !running;

/** Which writes the phone has refused, each tracked on its own so one good write never hides another failure. */
export function noteWrite(failing: string[], key: string, ok: boolean): string[] {
  if (ok) return failing.includes(key) ? failing.filter((k) => k !== key) : failing;
  return failing.includes(key) ? failing : [...failing, key];
}
export const storageProblem = (failing: string[]): boolean => failing.length > 0;

export type PaywallNote = 'canceled' | 'declined' | 'pending' | 'owned' | 'unconfirmed' | 'noOffer' | 'restored' | 'nothingToRestore' | null;
export type PaywallState = { kind: 'loading' } | { kind: 'down' } | { kind: 'plans' };

/** What the paywall shows for a store answer. An empty or unusable list is a store failure, not an empty screen. */
export function paywallState(loaded: { plans: unknown[] | null; failed: boolean }): PaywallState {
  if (loaded.failed) return { kind: 'down' };
  if (loaded.plans === null) return { kind: 'loading' };
  return loaded.plans.length === 0 ? { kind: 'down' } : { kind: 'plans' };
}

/** The line shown for a purchase outcome. Only a real store failure moves the screen to Try again. */
export function outcomeNote(outcome: 'canceled' | 'declined' | 'pending' | 'owned' | 'unconfirmed' | 'store'): { note: PaywallNote; down: boolean } {
  return outcome === 'store' ? { note: null, down: true } : { note: outcome, down: false };
}

/**
 * The Back path of the welcome steps. Back on a later step returns one step, keeping what was typed.
 * On the first step there is nowhere to go back to, so the phone's own Back leaves the app as usual.
 */
export const welcomeBack = (step: number): number | null => (step > 0 ? step - 1 : null);
