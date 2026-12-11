import { Directory, File, Paths } from 'expo-file-system';

/** Working copies of the photos in a run, so a retry after the app closes does not depend on the picker's cache. */
export const sourcesDir = (): Directory => new Directory(Paths.document, 'sources');

const extOf = (uri: string): string => (uri.split('?')[0].match(/\.([A-Za-z0-9]{2,5})$/)?.[1] ?? 'jpg').toLowerCase();

/**
 * The address to stamp from: an app owned copy of the picked photo, made the first time and found again
 * by name after a restart. If a copy cannot be made the picked photo itself is used, as before.
 */
export async function durableSource(runId: string, itemId: string, uri: string): Promise<string> {
  try {
    const dir = sourcesDir();
    if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
    const copy = new File(dir, `${runId}_${itemId}.${extOf(uri)}`);
    if (copy.exists) return copy.uri;
    await new File(uri).copy(copy);
    return copy.uri;
  } catch {
    return uri;
  }
}
