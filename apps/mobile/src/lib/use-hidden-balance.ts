import { useCallback, useEffect, useState } from 'react';
import { storage } from './storage';

const KEY = 'hide-balance';

/** Whether this phone hides amounts. Hidden until we know, so they never flash on screen. */
export function useHiddenBalance(): [hidden: boolean, setHidden: (hidden: boolean) => void] {
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    storage.get(KEY).then(
      (value) => {
        setHidden(value === 'yes');
      },
      () => {
        setHidden(false);
      },
    );
  }, []);
  const save = useCallback((next: boolean) => {
    setHidden(next);
    // Not worth an error message: it only has to be tapped again next time.
    storage.set(KEY, next ? 'yes' : 'no').catch(() => undefined);
  }, []);
  return [hidden, save];
}
