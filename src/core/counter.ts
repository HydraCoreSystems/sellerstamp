/**
 * The free stamp count. Thirty stamps are free, counted on the phone. After that a subscription or the
 * lifetime unlock lifts the count and changes nothing else: the free app is the whole app.
 *
 * A stamp is counted once, when it is made. A preview is not a stamp, a photo that failed is not a
 * stamp, and trying a failed photo again counts only if it finally works.
 */

export const FREE_STAMPS = 30;

export interface Counter {
  used: number;
  /**
   * Ids of the stamps already counted, newest last, so counting the same stamp twice (a retry, a restart
   * after a crash) never moves the count. Kept short: only recent stamps can be counted again.
   */
  ids?: string[];
}

const MAX_IDS = 400;

export const EMPTY_COUNTER: Counter = { used: 0 };

export function readCounter(raw: unknown): Counter {
  const used = (raw as { used?: unknown } | null)?.used;
  if (!(typeof used === 'number' && Number.isFinite(used) && used >= 0)) return EMPTY_COUNTER;
  const raws = (raw as { ids?: unknown }).ids;
  const ids = Array.isArray(raws) ? raws.filter((x): x is string => typeof x === 'string').slice(-MAX_IDS) : [];
  return ids.length ? { used: Math.floor(used), ids } : { used: Math.floor(used) };
}

/** Stamps left before the paywall. Infinity once the seller has unlocked everything. */
export function remaining(c: Counter, unlimited: boolean): number {
  return unlimited ? Infinity : Math.max(0, FREE_STAMPS - c.used);
}

export const addStamps = (c: Counter, n: number): Counter => ({ ...c, used: c.used + Math.max(0, Math.floor(n)) });

/** Counts one stamp by its id. The same id again changes nothing. */
export function countOnce(c: Counter, id: string): Counter {
  if (c.ids?.includes(id)) return c;
  return { used: c.used + 1, ids: [...(c.ids ?? []), id].slice(-MAX_IDS) };
}

/** Whether a batch of this size fits in what is left. */
export const fits = (c: Counter, unlimited: boolean, batch: number): boolean => remaining(c, unlimited) >= batch;
