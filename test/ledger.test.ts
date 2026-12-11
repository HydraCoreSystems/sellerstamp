import { describe, expect, it } from 'vitest';
import { FREE_STAMPS, countOnce, readCounter, remaining, type Counter } from '../src/core/counter';
import { newDesign } from '../src/core/design';
import { hasUnsaved, newLedger, reconcile, restoreLedger, runLedger, stampKey, unsavedCopies, type Ledger } from '../src/core/ledger';
import { startBatch } from '../src/core/queue';

const profile = { sellerName: 'Pat', roomName: 'Room', sellerNumber: '', secondLine: '' };
const design = newDesign('d1', profile as never);

/** A tiny phone: a storage file, a counter file, and a folder of stamped copies that survive a kill. */
function phone(n: number) {
  const w = {
    ledgerText: null as string | null,
    counter: { used: 0 } as Counter,
    files: new Set<string>(),
    saves: 0,
    killAfterSaves: Infinity,
    killBeforeCount: false,
    writeFails: false,
    dead: false,
  };
  const photos = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, uri: `file:///src/${i}.jpg` }));
  const start = () => newLedger({ runId: 'r1', design, adjusts: {}, items: startBatch(photos), now: 1 });
  const ports = {
    save: (l: Ledger) => {
      if (w.dead) return false;
      if (w.writeFails) return false;
      w.ledgerText = JSON.stringify(l);
      w.saves += 1;
      if (w.saves >= w.killAfterSaves) w.dead = true;
      return true;
    },
    count: (key: string) => {
      if (w.dead) return false;
      w.counter = countOnce(w.counter, key);
      return true;
    },
    onUpdate: () => undefined,
  };
  const stamp = async (item: { id: string }) => {
    if (w.dead) throw new Error('process is gone');
    const uri = `file:///docs/stamped/${item.id}.jpg`;
    w.files.add(uri);
    return uri;
  };
  /** The next start of the app: read what survived, fix the count, and carry on. */
  const reopen = () => {
    w.dead = false;
    w.killAfterSaves = Infinity;
    w.saves = 0;
    const l = restoreLedger(w.ledgerText ? JSON.parse(w.ledgerText) : null, (u) => w.files.has(u));
    w.counter = reconcile(readCounter(JSON.parse(JSON.stringify(w.counter))), l);
    return l;
  };
  return { w, photos, start, ports, stamp, reopen };
}

describe('stamped photos survive the app being killed', () => {
  it('keeps every finished copy and counts each once after a kill in the middle of a batch', async () => {
    const p = phone(5);
    p.w.killAfterSaves = 6; // dies as photo 3 finishes: 2 saves per photo (working, done)
    await runLedger({ ledger: p.start(), ports: p.ports, stamp: p.stamp, allowance: Infinity });
    const l = p.reopen()!;
    expect(l.items.filter((x) => x.status === 'done').length).toBe(3);
    expect(unsavedCopies(l).length).toBe(3);
    expect(p.w.counter.used).toBe(3);
    // Opening again changes nothing.
    p.reopen();
    expect(p.w.counter.used).toBe(3);
  });

  it('counts a photo that was recorded but not yet counted when the app died, exactly once', async () => {
    const p = phone(2);
    p.w.killAfterSaves = 2; // photo 0 saved as done, then dead before the count
    await runLedger({ ledger: p.start(), ports: p.ports, stamp: p.stamp, allowance: Infinity });
    expect(p.w.counter.used).toBe(0);
    const l = p.reopen()!;
    expect(p.w.counter.used).toBe(1);
    expect(l.items[0].status).toBe('done');
    p.reopen();
    expect(p.w.counter.used).toBe(1);
  });

  it('never counts a photo that died while being stamped, and puts it back in line', async () => {
    const p = phone(2);
    p.w.killAfterSaves = 1; // only the working mark was recorded
    await runLedger({ ledger: p.start(), ports: p.ports, stamp: p.stamp, allowance: Infinity });
    const l = p.reopen()!;
    expect(l.items.map((x) => x.status)).toEqual(['waiting', 'waiting']);
    expect(p.w.counter.used).toBe(0);
    const done = await runLedger({ ledger: l, ports: p.ports, stamp: p.stamp, allowance: Infinity });
    expect(done.items.every((x) => x.status === 'done')).toBe(true);
    expect(p.w.counter.used).toBe(2);
  });

  it('turns a done photo whose file is gone into a failed one the seller can retry, counted only once', async () => {
    const p = phone(2);
    const first = await runLedger({ ledger: p.start(), ports: p.ports, stamp: p.stamp, allowance: Infinity });
    expect(p.w.counter.used).toBe(2);
    p.w.files.delete(first.items[0].outputUri as string);
    const l = p.reopen()!;
    expect(l.items[0].status).toBe('failed');
    expect(l.items[0].error).toMatch(/gone/);
    const again = await runLedger({ ledger: l, ports: p.ports, stamp: p.stamp, allowance: Infinity, only: 'p0' });
    expect(again.items[0].status).toBe('done');
    expect(p.w.counter.used).toBe(2);
  });

  it('retrying a photo that failed counts it only when it finally works', async () => {
    const p = phone(1);
    let tries = 0;
    const flaky = async (item: { id: string }) => {
      tries += 1;
      if (tries === 1) throw new Error('Could not read this photo');
      return p.stamp(item);
    };
    const one = await runLedger({ ledger: p.start(), ports: p.ports, stamp: flaky, allowance: Infinity });
    expect(one.items[0].status).toBe('failed');
    expect(p.w.counter.used).toBe(0);
    const two = await runLedger({ ledger: one, ports: p.ports, stamp: flaky, allowance: Infinity, only: 'p0' });
    expect(two.items[0].status).toBe('done');
    expect(p.w.counter.used).toBe(1);
    await runLedger({ ledger: two, ports: p.ports, stamp: flaky, allowance: Infinity, only: 'p0' });
    expect(p.w.counter.used).toBe(1);
  });

  it('does not count a stamp twice when the same photo is counted again', () => {
    let c: Counter = { used: 0 };
    c = countOnce(c, stampKey('r', 'a'));
    c = countOnce(c, stampKey('r', 'a'));
    expect(c.used).toBe(1);
    expect(countOnce(c, stampKey('r2', 'a')).used).toBe(2);
  });

  it('reads an old saved count with no ids, and a damaged one as zero', () => {
    expect(readCounter({ used: 12 })).toEqual({ used: 12 });
    expect(readCounter({ used: 12, ids: ['x', 5, 'y'] })).toEqual({ used: 12, ids: ['x', 'y'] });
    expect(readCounter('junk')).toEqual({ used: 0 });
  });

  it('tells the screen whether stamped photos are still unsaved', async () => {
    const p = phone(2);
    const l = await runLedger({ ledger: p.start(), ports: p.ports, stamp: p.stamp, allowance: Infinity });
    expect(hasUnsaved(l)).toBe(true);
    expect(hasUnsaved({ ...l, savedUris: unsavedCopies(l) })).toBe(false);
    expect(hasUnsaved({ ...l, savedUris: [unsavedCopies(l)[0]] })).toBe(true);
    expect(hasUnsaved(null)).toBe(false);
  });

  it('stops at the free limit and holds the rest, with the count at the limit', async () => {
    const p = phone(5);
    p.w.counter = { used: FREE_STAMPS - 2 };
    const l = await runLedger({ ledger: p.start(), ports: p.ports, stamp: p.stamp, allowance: remaining(p.w.counter, false) });
    expect(l.items.map((x) => x.status)).toEqual(['done', 'done', 'blocked', 'blocked', 'blocked']);
    expect(p.w.counter.used).toBe(FREE_STAMPS);
  });

  it('reports a write the phone refused, and still keeps the stamped copy', async () => {
    const p = phone(1);
    p.w.writeFails = true;
    let failures = 0;
    const l = await runLedger({ ledger: p.start(), ports: { ...p.ports, onStorageFailure: () => (failures += 1) }, stamp: p.stamp, allowance: Infinity });
    expect(failures).toBeGreaterThan(0);
    expect(l.items[0].status).toBe('done');
  });

  it('refuses a damaged ledger', () => {
    expect(restoreLedger(null, () => true)).toBeNull();
    expect(restoreLedger({ v: 1, runId: 'r', design, items: [{ id: 1 }] }, () => true)).toBeNull();
    expect(restoreLedger({ v: 2 }, () => true)).toBeNull();
  });

  it('does not count a stamp while the ledger write fails, then counts it once a later write lands', async () => {
    const p = phone(3);
    let call = 0;
    const flaky = { ...p.ports, save: (l: Ledger) => (++call <= 3 ? false : p.ports.save(l)) };
    const l = await runLedger({ ledger: p.start(), ports: flaky, stamp: p.stamp, allowance: Infinity });
    // Photos 1 and 2 finished while writes failed. Nothing was counted at that moment.
    expect(l.items.every((x) => x.status === 'done')).toBe(true);
    // The first good write holds every done photo, so all three are counted exactly once.
    expect(p.w.counter.used).toBe(3);
    expect(p.w.counter.ids?.length).toBe(3);
  });

  it('never counts a stamp the ledger never recorded', async () => {
    const p = phone(2);
    p.w.writeFails = true;
    await runLedger({ ledger: p.start(), ports: p.ports, stamp: p.stamp, allowance: Infinity });
    expect(p.w.counter.used).toBe(0);
  });
});
