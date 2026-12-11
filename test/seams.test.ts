/**
 * The seams between screens and the logic under them: what a seller can do at each screen, in order,
 * with the phone refusing writes, the app dying, and a backup coming back. The screens themselves are not
 * drawn here (no React Native renderer is installed). They call these functions and show the answer.
 */
import { describe, expect, it } from 'vitest';
import { FREE_STAMPS, countAndWrite, countOnce, mergeCounters, readCounter, remaining, type Counter } from '../src/core/counter';
import { MAX_DESIGNS, newDesign } from '../src/core/design';
import { maybeSaved, newLedger, reconcile, restoreLedger, saveCopies, stampKey, unsavedCopies, type Ledger } from '../src/core/ledger';
import { unpaidOutcome } from '../src/core/purchase';
import { startBatch } from '../src/core/queue';
import { designRoom, leaveDecision, mayLeaveBatch, noteWrite, outcomeNote, paywallState, pickDecision, startDecision, storageProblem, welcomeBack } from '../src/core/screens';

const profile = { sellerName: 'Pat', roomName: 'Room', sellerNumber: '', secondLine: '' };
const design = newDesign('d1', profile as never);

function done(n: number): Ledger {
  const items = startBatch(Array.from({ length: n }, (_, i) => ({ id: `p${i}`, uri: `file:///src/${i}.jpg` }))).map((x, i) => ({ ...x, status: 'done' as const, outputUri: `file:///stamped/${i}.jpg` }));
  return newLedger({ runId: 'r1', design, profile: profile as never, adjusts: {}, items, now: 1 });
}

describe('Studio: designs and starting', () => {
  it('adding or copying stops at the limit with a message, not a silent no', () => {
    expect(designRoom(MAX_DESIGNS - 1)).toBe('ok');
    expect(designRoom(MAX_DESIGNS)).toBe('limit');
  });
  it('Start does nothing while a run is active, begins when nothing is unsaved, asks when something is', () => {
    expect(startDecision({ running: true, unsaved: 3 })).toBe('blocked');
    expect(startDecision({ running: false, unsaved: 0 })).toBe('begin');
    expect(startDecision({ running: false, unsaved: 2 })).toBe('ask');
  });
});

describe('Home: picking photos, leaving, discarding', () => {
  it('waits while busy or running, asks before replacing unsaved photos, otherwise goes', () => {
    expect(pickDecision({ busy: true, running: false, unsaved: 0 })).toBe('wait');
    expect(pickDecision({ busy: false, running: true, unsaved: 0 })).toBe('wait');
    expect(pickDecision({ busy: false, running: false, unsaved: 4 })).toBe('ask');
    expect(pickDecision({ busy: false, running: false, unsaved: 0 })).toBe('go');
  });
  it('leaving a batch with unsaved copies asks first', () => {
    expect(leaveDecision(0)).toBe('leave');
    expect(leaveDecision(1)).toBe('ask');
    expect(mayLeaveBatch(true)).toBe(false);
    expect(mayLeaveBatch(false)).toBe(true);
  });
});

describe('the storage banner', () => {
  it('stays up until every refused write has worked again, and one good write does not hide another failure', () => {
    let f: string[] = [];
    f = noteWrite(f, 'counter', false);
    f = noteWrite(f, 'ledger', false);
    expect(storageProblem(f)).toBe(true);
    f = noteWrite(f, 'ledger', true);
    expect(storageProblem(f)).toBe(true);
    f = noteWrite(f, 'counter', true);
    expect(storageProblem(f)).toBe(false);
  });
});

describe('paywall states', () => {
  it('an empty or failed list is a store problem, never a blank screen', () => {
    expect(paywallState({ plans: null, failed: false })).toEqual({ kind: 'loading' });
    expect(paywallState({ plans: [], failed: false })).toEqual({ kind: 'down' });
    expect(paywallState({ plans: [1], failed: true })).toEqual({ kind: 'down' });
    expect(paywallState({ plans: [1, 2], failed: false })).toEqual({ kind: 'plans' });
  });
  it('only a store failure sends the screen to Try again; the rest show a line', () => {
    expect(outcomeNote('store')).toEqual({ note: null, down: true });
    for (const o of ['canceled', 'declined', 'pending', 'owned', 'unconfirmed'] as const) expect(outcomeNote(o)).toEqual({ note: o, down: false });
  });
  it('an unknown purchase state is unconfirmed, not declined', () => {
    expect(unpaidOutcome('pending')).toBe('pending');
    expect(unpaidOutcome('unspecified')).toBe('unconfirmed');
    expect(unpaidOutcome(undefined)).toBe('unconfirmed');
    expect(unpaidOutcome('canceled')).toBe('unconfirmed');
  });
});

describe('welcome: Back', () => {
  it('goes one step back and leaves the app from the first step', () => {
    expect(welcomeBack(2)).toBe(1);
    expect(welcomeBack(1)).toBe(0);
    expect(welcomeBack(0)).toBeNull();
  });
});

describe('the counter write retry', () => {
  it('a refused write is written again on retry and never reported as done', () => {
    let disk: Counter | null = null;
    let refuse = true;
    const write = (c: Counter) => (refuse ? false : ((disk = c), true));
    const a = countAndWrite({ used: 0 }, false, 'k1', write);
    expect(a.ok).toBe(false);
    expect(a.counter.used).toBe(1);
    refuse = false;
    const b = countAndWrite(a.counter, a.dirty, 'k1', write);
    expect(b.ok).toBe(true);
    expect(b.counter.used).toBe(1);
    expect(disk).toEqual(b.counter);
    const c = countAndWrite(b.counter, b.dirty, 'k1', write);
    expect(c.counter).toBe(b.counter);
  });
});

describe('gallery save', () => {
  const ports = (o: { granted?: boolean; fail?: string[]; killAt?: number }) => {
    const roll: string[] = [];
    const writes: Ledger[] = [];
    let n = 0;
    return {
      roll,
      writes,
      p: {
        allowed: async () => ({ granted: o.granted ?? true, canAskAgain: true }),
        place: async (u: string) => {
          if (o.killAt !== undefined && ++n === o.killAt) throw new Error('killed');
          if (o.fail?.includes(u)) return 'failed' as const;
          roll.push(u);
          return 'saved' as const;
        },
        persist: (l: Ledger) => (writes.push(l), true),
      },
    };
  };
  it('saves each copy once and records it right away', async () => {
    const x = ports({});
    const r = await saveCopies(done(3), x.p);
    expect(x.roll).toHaveLength(3);
    expect(unsavedCopies(r.ledger)).toEqual([]);
    expect(x.writes.some((l) => l.saving)).toBe(true);
    expect(r.ledger.saving).toBeNull();
    const again = await saveCopies(r.ledger, ports({}).p);
    expect(again.failed).toEqual([]);
    expect(x.roll).toHaveLength(3);
  });
  it('does not touch the gallery when the pre-save ledger write is refused', async () => {
    const x = ports({});
    const l = done(3);
    const r = await saveCopies(l, { ...x.p, persist: () => false });
    expect(r.storageFailed).toBe(true);
    expect(r.failed).toEqual(unsavedCopies(l));
    expect(x.roll).toEqual([]);
  });

  it('stops on a refused completion write and retries without placing the same copy twice', async () => {
    const x = ports({});
    const r = await saveCopies(done(3), { ...x.p, persist: (l) => l.saving ? x.p.persist(l) : false });
    expect(r.storageFailed).toBe(true);
    expect(x.roll).toEqual(['file:///stamped/0.jpg']);
    expect(maybeSaved(x.writes[0])).toEqual(['file:///stamped/0.jpg']);
    const retry = await saveCopies(r.ledger, x.p);
    expect(retry.storageFailed).toBeUndefined();
    expect(x.roll).toEqual(['file:///stamped/0.jpg', 'file:///stamped/1.jpg', 'file:///stamped/2.jpg']);
  });
  it('a refused permission saves nothing and says whether asking again is possible', async () => {
    const x = ports({ granted: false });
    const r = await saveCopies(done(2), x.p);
    expect(r.allowed).toBe(false);
    expect(x.roll).toEqual([]);
  });
  it('a failed copy stays unsaved and the others are saved', async () => {
    const x = ports({ fail: ['file:///stamped/1.jpg'] });
    const r = await saveCopies(done(3), x.p);
    expect(r.failed).toEqual(['file:///stamped/1.jpg']);
    expect(unsavedCopies(r.ledger)).toEqual(['file:///stamped/1.jpg']);
  });
  it('a death in the middle of a save leaves a warning for that one copy, and the earlier copies are not saved twice', async () => {
    const x = ports({ killAt: 2 });
    await expect(saveCopies(done(3), x.p)).rejects.toThrow('killed');
    const last = x.writes[x.writes.length - 1];
    expect(maybeSaved(last)).toEqual(['file:///stamped/1.jpg']);
    const back = restoreLedger(JSON.parse(JSON.stringify(last)), () => true)!;
    expect(maybeSaved(back)).toEqual(['file:///stamped/1.jpg']);
    expect(back.savedUris).toEqual(['file:///stamped/0.jpg']);
  });
});

describe('backup and restore', () => {
  const plain = (used: number, ids: string[]): Counter => ({ used, ids });
  it('a restore with only the plain copy keeps its count', () => {
    expect(mergeCounters(null, plain(12, ['a']))).toEqual(plain(12, ['a']));
  });
  it('a missing secure copy and no plain copy starts at zero, never below an existing count', () => {
    expect(mergeCounters(null, null).used).toBe(0);
    expect(mergeCounters(plain(20, []), null).used).toBe(20);
  });
  it('with both copies the higher count wins and ids from both are kept', () => {
    const m = mergeCounters(plain(9, ['a', 'b']), plain(7, ['b', 'c']));
    expect(m.used).toBe(9);
    expect(m.ids).toEqual(['a', 'b', 'c']);
  });
  it('an old backup lowers nothing the secure copy knows, and a stamp counted in one copy is not counted again', () => {
    const m = mergeCounters(plain(5, ['r1:p0']), plain(3, ['r1:p0']));
    expect(countOnce(m, 'r1:p0')).toBe(m);
  });
  it('a restored ledger with finished stamps counts each once; the stamped files are not backed up so they become failed', () => {
    const l = done(3);
    const restored = restoreLedger(JSON.parse(JSON.stringify(l)), () => false)!;
    expect(restored.items.every((x) => x.status === 'failed')).toBe(true);
    expect(restored.design).toEqual(l.design);
    expect(restored.profile).toEqual(l.profile);
    // The count after the restore: the ids from the backed up counter stop a double count.
    let c: Counter = { used: 0 };
    for (const x of l.items) c = countOnce(c, stampKey(l.runId, x.id));
    const after = reconcile(mergeCounters(null, c), l);
    expect(after.used).toBe(3);
    expect(remaining(after, false)).toBe(FREE_STAMPS - 3);
  });
  it('the saved count survives a round trip through its stored text', () => {
    const c = countOnce(countOnce({ used: 0 }, 'x'), 'y');
    expect(readCounter(JSON.parse(JSON.stringify(c)))).toEqual(c);
  });
});

describe('Studio font chips: no misleading specimen line', () => {
  it('the large specimen line under the font chips is gone, so the only picture of a font is the stamp itself', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync('src/app/studio.tsx', 'utf8');
    // The old line drew the seller's words in the system sans face for every choice. Nothing in Studio may draw
    // a text specimen whose weight follows the Bold switch without also naming the chosen family.
    expect(src).not.toMatch(/sampleLine/);
    expect(src).not.toMatch(/fontWeight:\s*draft\.bold/);
    expect(src).not.toMatch(/fontSize:\s*20,\s*color:\s*colors\.ivory/);
  });
});
