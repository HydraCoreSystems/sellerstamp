import { beforeEach, describe, expect, it, vi } from 'vitest';
import { newDesign } from '../src/core/design';
import { runLedger, type Ledger } from '../src/core/ledger';
import { readProfile } from '../src/core/profile';

const disk = vi.hoisted(() => ({
  files: new Map<string, number>(),
  ledger: null as Ledger | null,
  now: 0,
  refusal: false,
}));

vi.mock('expo-file-system', () => {
  class Directory {
    uri: string;
    exists = true;
    constructor(base: string, path: string) { this.uri = `${base}/${path}`; }
    create() {}
    list() {
      return [...disk.files.keys()].filter((uri) => uri.startsWith(`${this.uri}/`)).map((uri) => new File(uri));
    }
  }
  class File {
    uri: string;
    constructor(base: string | Directory, path?: string) { this.uri = typeof base === 'string' ? base : `${base.uri}/${path}`; }
    get exists() { return disk.files.has(this.uri); }
    get modificationTime() { return disk.files.get(this.uri); }
    async copy(dest: File) {
      if (!this.exists) throw new Error('missing source');
      disk.files.set(dest.uri, disk.now);
    }
    async move(dest: File) {
      await this.copy(dest);
      this.delete();
    }
    delete() { disk.files.delete(this.uri); }
  }
  return { Directory, File, Paths: { document: 'file:///app' } };
});
vi.mock('../src/lib/readable', () => ({ forgetReadableCopies: () => undefined }));
vi.mock('../src/lib/stampPhoto', async () => {
  const { Directory } = await import('expo-file-system');
  return { stampedDir: () => new Directory('file:///app', 'stamped') };
});
vi.mock('../src/lib/storage', () => ({
  KEYS: { ledger: 'ledger' },
  loadJson: () => disk.ledger,
  saveJson: (_key: string, ledger: Ledger) => {
    if (disk.refusal) return false;
    disk.ledger = structuredClone(ledger);
    return true;
  },
}));

describe('durable batch sources', () => {
  beforeEach(() => {
    vi.resetModules();
    disk.ledger = null;
    disk.refusal = false;
    disk.files.clear();
    disk.now = 1;
  });

  async function begin() {
    const { startSession } = await import('../src/lib/session');
    const { beginRun } = await import('../src/lib/ledgerStore');
    const photos = ['first', 'second'].map((id) => ({ id, uri: `file:///cache/${id}.jpg`, width: 80, height: 80 }));
    for (const photo of photos) disk.files.set(photo.uri, disk.now);
    startSession(photos);
    const profile = readProfile(null);
    const status = await beginRun(newDesign('test', profile), profile);
    return { photos, status };
  }

  it('can stamp the second item after a kill before it starts, even after picker files disappear', async () => {
    const { photos, status } = await begin();
    expect(status).toBe('ready');
    const { persistLedger } = await import('../src/lib/ledgerStore');
    const ports = { save: persistLedger, count: () => true, onUpdate: () => undefined };
    const out = 'file:///app/stamped/first.jpg';
    await runLedger({
      ledger: disk.ledger!, ports, allowance: 2, only: 'first',
      stamp: async () => { disk.files.set(out, disk.now); return out; },
    });
    for (const photo of photos) disk.files.delete(photo.uri);
    vi.resetModules();
    const { bootLedger } = await import('../src/lib/ledgerStore');
    const restored = bootLedger()!;
    expect(restored.items.map((item) => item.status)).toEqual(['done', 'waiting']);
    const second = restored.items[1].sourceUri;
    expect(second).toMatch(/^file:\/\/\/app\/sources\//);
    expect(disk.files.has(second)).toBe(true);
    const resumed = await runLedger({
      ledger: restored, ports, allowance: 1,
      stamp: async (item) => {
        expect(item.sourceUri).toBe(second);
        return 'file:///app/stamped/second.jpg';
      },
    });
    expect(resumed.items[1].status).toBe('done');
  });

  it('keeps every open source on a three-day boot while removing unreferenced copies', async () => {
    await begin();
    const stray = 'file:///app/sources/old.jpg';
    disk.files.set(stray, disk.now);
    const now = vi.spyOn(Date, 'now').mockReturnValue(3 * 86_400_000 + 2);
    try {
      vi.resetModules();
      const { bootLedger } = await import('../src/lib/ledgerStore');
      expect(bootLedger()?.items.every((item) => disk.files.has(item.sourceUri))).toBe(true);
      expect(disk.files.has(stray)).toBe(false);
    } finally {
      now.mockRestore();
    }
  });

  it('does not expose a run whose initial ledger write was refused', async () => {
    disk.refusal = true;
    expect((await begin()).status).toBe('storage');
    const { getSession } = await import('../src/lib/session');
    expect(getSession().items).toEqual([]);
    expect(disk.ledger).toBeNull();
  });
});
