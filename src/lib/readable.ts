import { File, FileMode } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Platform } from 'react-native';
import { makeConverter } from '../core/heic';

/** The phone's side of the HEIC converter in core/heic. Everything happens on the phone. */
const converter = makeConverter({
  platform: Platform.OS,
  sdk: typeof Platform.Version === 'number' ? Platform.Version : Number(Platform.Version),
  readHead: (uri, length) => {
    const handle = new File(uri).open(FileMode.ReadOnly);
    try {
      return handle.readBytesSync(length);
    } finally {
      handle.close();
    }
  },
  toJpeg: async (uri) => {
    const context = ImageManipulator.manipulate(uri);
    try {
      const image = await context.renderAsync();
      try {
        const out = await image.saveAsync({ format: SaveFormat.JPEG, compress: 1 });
        return out.uri;
      } finally {
        image.release();
      }
    } finally {
      context.release();
    }
  },
  exists: (uri) => new File(uri).exists,
  remove: (uri) => {
    try {
      const f = new File(uri);
      if (f.exists) f.delete();
    } catch {
      // A copy that will not delete is harmless: the cache is cleared by the phone.
    }
  },
});

export const readablePhoto = converter.readable;
export const forgetReadableCopies = converter.forget;
