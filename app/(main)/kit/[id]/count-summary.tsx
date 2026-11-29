import { useRef } from 'react';
import { Alert, StyleSheet, Text } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { Row } from '@/components/Row';
import { Screen } from '@/components/Screen';
import { colors } from '@/constants/theme';
import { useSession } from '@/context/SessionContext';
import { useKit } from '@/hooks/useKit';
import { kitRepository } from '@/repositories';
import { saveErrorMessage } from '@/utils/saveErrorMessage';

/** M4b Resumen del conteo: expected vs counted, shown before the record is saved. */
export default function CountSummaryScreen() {
  const { id, items, loading } = useKit();
  const { session } = useSession();
  const { counts, note } = useLocalSearchParams<{ counts: string; note?: string }>();
  const saving = useRef(false);
  const real: Record<string, number> = counts ? JSON.parse(counts) : {};

  if (loading) return <Notice>Cargando insumos...</Notice>;

  const diffs = items
    .map((i) => ({ ...i, real: real[i.id] ?? i.current, diff: (real[i.id] ?? i.current) - i.expected }))
    .filter((i) => i.diff !== 0);
  const missing = diffs.some((d) => d.diff < 0);

  const confirm = async () => {
    if (!session || saving.current) return;
    saving.current = true;
    try {
      await kitRepository.saveCheck(
        {
          kitId: id,
          counts: items.map((i) => ({ itemId: i.id, itemName: i.name, foundQty: real[i.id] ?? i.current, expiredOrDamaged: false })),
          note: note?.trim(),
        },
        session,
      );
      router.replace({ pathname: '/saved', params: { kitId: id } });
    } catch (error) {
      Alert.alert('No se pudo guardar', saveErrorMessage(error));
    } finally {
      saving.current = false;
    }
  };

  return (
    <Screen>
      <Text style={styles.title}>{diffs.length} diferencias encontradas</Text>
      {diffs.map((d) => (
        <Row key={d.id} label={`${d.name} (esp. ${d.expected}, real ${d.real})`} value={d.diff > 0 ? `+${d.diff}` : `${d.diff}`} highlight={d.diff < 0} />
      ))}
      {missing ? (
        <Notice tone="warning">Faltan insumos respecto a lo esperado. El administrador revisará si hay merma no justificada.</Notice>
      ) : null}
      <Notice>Una vez confirmado, el conteo no se puede editar.</Notice>
      <Button title="Confirmar" onPress={confirm} />
      <Button title="Volver a editar" variant="secondary" onPress={() => router.back()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 20, fontWeight: '700', color: colors.primary },
});
