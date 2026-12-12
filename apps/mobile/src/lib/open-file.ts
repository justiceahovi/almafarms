import { Linking } from 'react-native';
import { session } from './session';

/** Opens a private PDF in the phone's browser, which can save or share it. */
export async function openFile(path: string): Promise<void> {
  const { link } = await session.request<{ link: string }>(path);
  await Linking.openURL(session.url(`files/${link}`));
}
