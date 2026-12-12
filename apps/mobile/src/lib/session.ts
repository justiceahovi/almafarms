import Constants from 'expo-constants';
import { useSyncExternalStore } from 'react';
import { SessionManager } from './session-manager';
import { storage } from './storage';

function apiUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL;
  if (configured) return configured.replace(/\/$/, '');
  // In development the API runs on the computer the app is loaded from.
  const host = __DEV__ ? Constants.expoConfig?.hostUri?.split(':')[0] : undefined;
  return `http://${host ?? 'localhost'}:4000`;
}

export const session = new SessionManager(apiUrl(), storage);

export const useSession = () => useSyncExternalStore(session.subscribe, session.getState);
