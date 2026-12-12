import type { DocumentKind } from '@almafarms/shared';
import { getDocumentAsync } from 'expo-document-picker';
import { CameraType, launchCameraAsync, requestCameraPermissionsAsync } from 'expo-image-picker';
import { ApiFailure } from './session-manager';
import { takeFile } from './take-file';

/** A photo, screenshot or PDF already on the phone. Null when the person changed their mind. */
export async function pickFile(): Promise<Uint8Array<ArrayBuffer> | null> {
  const picked = await getDocumentAsync({ type: ['application/pdf', 'image/jpeg', 'image/png'] });
  return picked.assets?.[0] ? takeFile(picked.assets[0].uri) : null;
}

/** Opens the camera, or the files for a proof. Null when the person changed their mind. */
export async function pickDocument(kind: DocumentKind): Promise<Uint8Array<ArrayBuffer> | null> {
  if (kind === 'qualified_proof') return pickFile();
  const { granted } = await requestCameraPermissionsAsync();
  if (!granted) {
    throw new ApiFailure(
      'no_camera',
      'Almafarms needs the camera for this photo. Allow it in your phone’s settings.',
    );
  }
  const photo = await launchCameraAsync({
    mediaTypes: ['images'],
    quality: 0.6,
    cameraType: kind === 'selfie' ? CameraType.front : CameraType.back,
  });
  return photo.assets?.[0] ? takeFile(photo.assets[0].uri) : null;
}
