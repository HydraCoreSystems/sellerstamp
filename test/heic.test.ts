import { describe, expect, it, vi } from 'vitest';
import { HEAD_BYTES, isHeic, makeConverter, type ConverterPorts } from '../src/core/heic';

/** The file type box that opens an ISO media file. */
function ftyp(major: string, ...compatible: string[]): Uint8Array {
  const size = 16 + compatible.length * 4;
  const out = new Uint8Array(size + 8);
  out[3] = size;
  const put = (at: number, text: string) => [...text].forEach((c, i) => (out[at + i] = c.charCodeAt(0)));
  put(4, 'ftyp');
  put(8, major);
  compatible.forEach((b, i) => put(16 + i * 4, b));
  put(size + 4, 'meta');
  return out;
}

const HEIC = ftyp('heic', 'mif1', 'heic', 'miaf');
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0, 16, 69, 120, 105, 102, 0, 0, 0, 0]);
const PNG = new Uint8Array([0x89, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13]);

describe('telling a HEIC photo from its first bytes', () => {
  it('knows the HEIC family', () => {
    expect(isHeic(HEIC)).toBe(true);
    expect(isHeic(ftyp('heix'))).toBe(true);
    expect(isHeic(ftyp('mif1', 'heic'))).toBe(true);
  });

  it('leaves everything else alone', () => {
    expect(isHeic(JPEG)).toBe(false);
    expect(isHeic(PNG)).toBe(false);
    expect(isHeic(ftyp('avif', 'mif1', 'miaf'))).toBe(false);
    expect(isHeic(ftyp('isom', 'mp42'))).toBe(false);
    expect(isHeic(new Uint8Array(0))).toBe(false);
  });
});

function ports(over: Partial<ConverterPorts> = {}) {
  const copies = new Set<string>();
  let n = 0;
  const remove = vi.fn((uri: string) => void copies.delete(uri));
  const p = {
    platform: 'android',
    readHead: vi.fn((uri: string, _length: number) => (uri.endsWith('.jpg') ? JPEG : HEIC)),
    toJpeg: vi.fn(async (_uri: string) => {
      const out = `copy${++n}.jpg`;
      copies.add(out);
      return out;
    }),
    exists: (uri: string) => copies.has(uri),
    remove,
    ...over,
  };
  return { p, copies, remove };
}

describe('handing the drawing library something it can read', () => {
  it('converts a HEIC photo once, however often it is drawn', async () => {
    const { p } = ports();
    const c = makeConverter(p);
    const all = await Promise.all([c.readable('a.heic'), c.readable('a.heic')]);
    expect(all).toEqual(['copy1.jpg', 'copy1.jpg']);
    expect(await c.readable('a.heic')).toBe('copy1.jpg');
    expect(p.toJpeg).toHaveBeenCalledTimes(1);
    expect(p.readHead).toHaveBeenCalledWith('a.heic', HEAD_BYTES);
  });

  it('passes other photos through untouched', async () => {
    const { p } = ports();
    expect(await makeConverter(p).readable('a.jpg')).toBe('a.jpg');
    expect(p.toJpeg).not.toHaveBeenCalled();
  });

  it('never touches a photo on iPhone', async () => {
    const { p } = ports({ platform: 'ios' });
    expect(await makeConverter(p).readable('a.heic')).toBe('a.heic');
    expect(p.readHead).not.toHaveBeenCalled();
    expect(p.toJpeg).not.toHaveBeenCalled();
  });

  it('hands back the photo itself when it cannot convert, and tries again next time', async () => {
    const toJpeg = vi.fn<(uri: string) => Promise<string>>().mockRejectedValueOnce(new Error('no decoder')).mockResolvedValue('later.jpg');
    const { p } = ports({ toJpeg, exists: () => true });
    const c = makeConverter(p);
    expect(await c.readable('a.heic')).toBe('a.heic');
    expect(await c.readable('a.heic')).toBe('later.jpg');
  });

  it('makes the copy again if the phone cleared it', async () => {
    const { p, copies } = ports();
    const c = makeConverter(p);
    await c.readable('a.heic');
    copies.clear();
    expect(await c.readable('a.heic')).toBe('copy2.jpg');
  });

  it('deletes its copies when the photos are done with, and never an original', async () => {
    const { p, copies, remove } = ports();
    const c = makeConverter(p);
    await c.readable('a.heic');
    await c.readable('b.jpg');
    c.forget();
    await new Promise((r) => setTimeout(r, 0));
    expect(remove.mock.calls).toEqual([['copy1.jpg']]);
    expect(copies.size).toBe(0);
  });
});

describe('HEIC on an Android phone too old to read it', () => {
  it('says so in plain words, on Android 8 and older', async () => {
    const { p } = ports({ sdk: 26 });
    await expect(makeConverter(p).readable('a.heic')).rejects.toThrow(/too old to read HEIC/);
    expect(p.toJpeg).not.toHaveBeenCalled();
  });
  it('still converts on Android 9 and newer, and leaves JPEG alone on old phones', async () => {
    const newer = ports({ sdk: 28 });
    expect(await makeConverter(newer.p).readable('a.heic')).toBe('copy1.jpg');
    const old = ports({ sdk: 24, readHead: () => new Uint8Array(64) });
    expect(await makeConverter(old.p).readable('a.jpg')).toBe('a.jpg');
  });
});
