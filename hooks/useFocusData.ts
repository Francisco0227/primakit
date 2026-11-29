import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';

/** Loads data each time the screen is shown. `load` must be memoized (useCallback) by the caller. */
export function useFocusData<T>(load: () => Promise<T>, initial: T) {
  const [data, setData] = useState<T>(initial);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      load()
        .then((result) => {
          if (!active) return;
          setData(result);
          setFailed(false);
        })
        .catch(() => active && setFailed(true))
        .finally(() => active && setLoading(false));
      return () => {
        active = false;
      };
    }, [load]),
  );

  return { data, loading, failed };
}
