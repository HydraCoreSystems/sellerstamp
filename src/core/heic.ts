/**
 * HEIC photos on Android. The drawing library has no HEIC reader there, so a HEIC photo is turned into a
 * JPEG copy before it is stamped. iPhone reads them as they are and never takes this path.
 */

/** The file types, named in the first bytes of a file, that hold HEIC pictures. AVIF is not one of them. */
const HEIC_BRANDS = ['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'mif1', 'msf1'];

/** How many bytes from the start of a file are enough to tell. */
export const HEAD_BYTES = 64;

/** Reads the file type box at the start of a file. The file's name is not trusted: pickers rename things. */
export function isHeic(head: Uint8Array): boolean {
  const word = (at: number) => String.fromCharCode(...head.subarray(at, at + 4));
  if (head.length < 12 || word(4) !== 'ftyp') return false;
  const size = ((head[0] << 24) | (head[1] << 16) | (head[2] << 8) | head[3]) >>> 0;
  const end = Math.min(size, head.length);
  // The main brand sits at 8. Compatible brands follow from 16, after a version number.
  const brands = [word(8)];
  for (let at = 16; at + 4 <= end; at += 4) brands.push(word(at));
  if (brands[0] === 'avif' || brands[0] === 'avis') return false;
  return brands.some((b) => HEIC_BRANDS.includes(b));
}

export const HEIC_UNSUPPORTED = 'This phone is too old to read HEIC photos. Choose a JPEG or PNG photo instead.';

export interface ConverterPorts {
  platform: string;
  /** The Android version number (API level). HEIC pictures can only be converted from Android 9 (API 28). */
  sdk?: number;
  /** The first bytes of the file. */
  readHead: (uri: string, length: number) => Uint8Array;
  /** Makes a JPEG copy at the same pixel size and returns its address. */
  toJpeg: (uri: string) => Promise<string>;
  exists: (uri: string) => boolean;
  remove: (uri: string) => void;
}

/**
 * Hands back an address the drawing library can read: the photo itself, or for a HEIC photo on Android
 * its JPEG copy. Each photo is converted once, however often it is drawn. The original is only read.
 * If anything goes wrong the photo itself is handed back, so the usual message says it could not be read.
 */
export function makeConverter(ports: ConverterPorts) {
  const made = new Map<string, Promise<string>>();

  async function readable(uri: string): Promise<string> {
    if (ports.platform !== 'android') return uri;
    const before = made.get(uri);
    if (before) {
      const copy = await before;
      if (copy === uri || ports.exists(copy)) return copy;
      // The phone cleared its cache. Make the copy again, unless another caller already started to.
      if (made.get(uri) === before) made.delete(uri);
      return readable(uri);
    }
    const next = (async () => {
      if (!isHeic(ports.readHead(uri, HEAD_BYTES))) return uri;
      // Android 8 and older have no HEIC decoder, so say so plainly instead of failing with a vague message.
      if (typeof ports.sdk === 'number' && ports.sdk < 28) throw new Error(HEIC_UNSUPPORTED);
      return await ports.toJpeg(uri);
    })();
    made.set(uri, next);
    try {
      return await next;
    } catch (e) {
      if (e instanceof Error && e.message === HEIC_UNSUPPORTED) {
        made.delete(uri);
        throw e;
      }
      made.delete(uri);
      return uri;
    }
  }

  /** Deletes every JPEG copy made so far, once the photos they came from are no longer being worked on. */
  function forget(): void {
    for (const [uri, job] of made) {
      job
        .then((copy) => {
          if (copy !== uri) ports.remove(copy);
        })
        .catch(() => {});
    }
    made.clear();
  }

  return { readable, forget };
}
