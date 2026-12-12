import { useNavigation } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { session } from './session';
import { ApiFailure } from './session-manager';

/** Data from the server, loaded again when the screen or the app comes back into view. */
export function useLoad<T>(path: string) {
  const navigation = useNavigation();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string>();
  const latest = useRef(0);
  const loading = useRef(false);

  const reload = useCallback(async () => {
    const request = ++latest.current;
    const current = () => request === latest.current;
    loading.current = true;
    try {
      const loaded = await session.request<T>(path);
      if (!current()) return;
      setData(loaded);
      setError(undefined);
    } catch (failure) {
      if (!(failure instanceof ApiFailure)) throw failure;
      if (current()) setError(failure.message);
    } finally {
      if (current()) loading.current = false;
    }
  }, [path]);

  useEffect(() => {
    // Not useFocusEffect: the first screen after signing in never gets a focus event.
    // It sets state only after the answer arrives.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload();
    const refresh = () => {
      if (!loading.current) void reload();
    };
    const stopListening = navigation.addListener('focus', refresh);
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      stopListening();
      appState.remove();
      latest.current += 1;
    };
  }, [navigation, reload]);

  /** Puts a newer answer in place, also of one still on its way. */
  const replace = useCallback((newer: T) => {
    latest.current += 1;
    loading.current = false;
    setData(newer);
  }, []);

  return { data, error, reload, replace };
}
