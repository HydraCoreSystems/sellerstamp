import * as MediaLibrary from 'expo-media-library/legacy';

// Saves ask for add only access, so the app can put photos in but cannot look at the rest of the library.
/** Asks for add only permission to save. */
export async function askToSave(): Promise<{ granted: boolean; canAskAgain: boolean }> {
  const perm = await MediaLibrary.requestPermissionsAsync(true);
  return { granted: perm.granted, canAskAgain: perm.canAskAgain };
}

/** Places one stamped copy in the camera roll. */
export async function placeCopy(uri: string): Promise<'saved' | 'failed'> {
  try {
    await MediaLibrary.saveToLibraryAsync(uri);
    return 'saved';
  } catch {
    return 'failed';
  }
}
