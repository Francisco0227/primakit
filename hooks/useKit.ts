import { useCallback, useState } from 'react';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { kitRepository } from '@/repositories';
import type { Kit, KitItem } from '@/types';

/** Reads the `id` route param and loads that kit and its items. Reloads each time the screen is shown. */
export function useKit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [kit, setKit] = useState<Kit>();
  const [items, setItems] = useState<KitItem[]>([]);
  const [loading, setLoading] = useState(true);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      kitRepository
        .getKit(id)
        .then((result) => {
          if (!active) return;
          setKit(result?.kit);
          setItems(result?.items ?? []);
        })
        .catch(() => active && setKit(undefined))
        .finally(() => active && setLoading(false));
      return () => {
        active = false;
      };
    }, [id]),
  );

  return { id, kit, items, loading };
}
