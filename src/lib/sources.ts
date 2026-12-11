import { Directory, File, Paths } from 'expo-file-system';

export const sourcesDir = (): Directory => new Directory(Paths.document, 'sources');

const extOf = (uri: string): string => (uri.split('?')[0].match(/\.([A-Za-z0-9]{2,5})$/)?.[1] ?? 'jpg').toLowerCase();

export const sourceFile = (runId: string, itemId: string, uri: string): File =>
  new File(sourcesDir(), `${runId}_${itemId}.${extOf(uri)}`);

/** A run starts only when all of its source addresses refer to complete, app-owned copies. */
export async function durableSource(runId: string, itemId: string, uri: string): Promise<string> {
  const dir = sourcesDir();
  const copy = sourceFile(runId, itemId, uri);
  if (uri === copy.uri || copy.exists) {
    if (!copy.exists) throw new Error('The working photo copy is missing.');
    return copy.uri;
  }
  dir.create({ intermediates: true, idempotent: true });
  const pending = new File(dir, `${runId}_${itemId}.pending`);
  if (pending.exists) pending.delete();
  await new File(uri).copy(pending);
  await pending.move(copy);
  return copy.uri;
}
