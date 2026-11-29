import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Chip } from '@/components/Chip';
import { Notice } from '@/components/Notice';
import { Row } from '@/components/Row';
import { Screen } from '@/components/Screen';
import { spacing } from '@/constants/theme';
import { useSession } from '@/context/SessionContext';
import { useFocusData } from '@/hooks/useFocusData';
import { useOutbox } from '@/hooks/useOutbox';
import { kitRepository } from '@/repositories';
import type { HistoryRecord } from '@/repositories/KitRepository';
import type { HistoryEntry } from '@/types';
import { pendingToHistory, toHistoryEntries } from '@/utils/historyEntries';

const filters: { label: string; value: HistoryEntry['type'] | 'todo' }[] = [
  { label: 'Todo', value: 'todo' },
  { label: 'Usos', value: 'uso' },
  { label: 'Conteos', value: 'conteo' },
  { label: 'Reposiciones', value: 'reposicion' },
];

/** M8 Mi historial: read-only list of the user's own records, including the ones not uploaded yet. */
export default function HistoryScreen() {
  const { session } = useSession();
  const uid = session?.uid ?? '';
  const { pending } = useOutbox();
  const [filter, setFilter] = useState<HistoryEntry['type'] | 'todo'>('todo');
  const load = useCallback(() => kitRepository.listMyHistory(uid), [uid]);
  const { data, loading, failed } = useFocusData<HistoryRecord[]>(load, []);

  const rows = toHistoryEntries(data, pendingToHistory(pending, uid)).filter((h) => filter === 'todo' || h.type === filter);

  return (
    <Screen>
      <View style={styles.filters}>
        {filters.map((f) => (
          <Chip key={f.value} label={f.label} selected={filter === f.value} onPress={() => setFilter(f.value)} />
        ))}
      </View>
      {loading ? <Notice>Cargando historial...</Notice> : null}
      {failed ? <Notice tone="error">No se pudo cargar el historial. Revisa tu conexión.</Notice> : null}
      {rows.map((h) => (
        <Row key={h.id} label={`${h.date} · ${h.action}`} value={h.pending ? `${h.kitId} · sin subir` : h.kitId} highlight={h.pending} />
      ))}
      {!loading && rows.length === 0 ? <Text>Sin registros.</Text> : null}
      <Notice>Los registros no se pueden editar. Para corregir, crea un registro nuevo con nota.</Notice>
    </Screen>
  );
}

const styles = StyleSheet.create({
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
