import { File } from 'expo-file-system';

/** Reads a photo or document, and removes the copy that was made for the app. */
export async function takeFile(uri: string): Promise<Uint8Array<ArrayBuffer>> {
  const file = new File(uri);
  try {
    return await file.bytes();
  } finally {
    // Photos of an ID should not stay behind on the phone.
    file.delete();
  }
}
