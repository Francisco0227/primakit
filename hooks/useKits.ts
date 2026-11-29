import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { kitRepository } from '@/repositories';
import type { Kit } from '@/types';

/** Loads the list of active kits. Reloads each time the screen is shown, so a new count is reflected. */
export function useKits() {
  const [kits, setKits] = useState<Kit[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      kitRepository
        .listKits()
        .then((result) => {
          if (!active) return;
          setKits(result);
          setFailed(false);
        })
        .catch(() => active && setFailed(true))
        .finally(() => active && setLoading(false));
      return () => {
        active = false;
      };
    }, []),
  );

  return { kits, loading, failed };
}
