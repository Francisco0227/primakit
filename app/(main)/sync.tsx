import { StyleSheet, Text } from 'react-native';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { Row } from '@/components/Row';
import { Screen } from '@/components/Screen';
import { colors } from '@/constants/theme';
import { useOutbox } from '@/hooks/useOutbox';
import { outbox } from '@/repositories';
import type { PendingRecord } from '@/services/outbox';
import { formatCheckDate } from '@/utils/summarizeKit';

const labels: Record<string, string> = { uso: 'Uso', reposicion: 'Reposición' };

function describe(record: PendingRecord): string {
  const { kitId, type, itemName, quantity } = record.data as Record<string, string | number | undefined>;
  if (record.collection === 'inventoryChecks') return `Conteo · ${kitId}`;
  if (record.collection === 'reports') return `Reporte · ${kitId}`;
  return `${labels[String(type)] ?? type} · ${itemName} ×${quantity} · ${kitId}`;
}

/** M9 Sincronización: records saved on the phone that are still waiting to be uploaded. */
export default function SyncScreen() {
  const { pending, discarded, syncing, lastSync } = useOutbox();

  return (
    <Screen>
      <Text style={styles.title}>{pending.length === 0 ? 'Todo sincronizado' : `${pending.length} registros pendientes`}</Text>
      {pending.map((r) => (
        <Row key={r.id} label={describe(r)} value={formatCheckDate(new Date(r.recordedAt))} />
      ))}
      {pending.length > 0 ? <Notice tone="warning">Se suben solos al haber señal. No desinstales la app ni borres sus datos.</Notice> : null}
      {discarded > 0 ? (
        <Notice tone="error">{`${discarded} registro(s) no se subieron: el servidor los rechazó o ya estaban guardados.`}</Notice>
      ) : null}
      <Button title={syncing ? 'Sincronizando…' : 'Reintentar ahora'} onPress={() => void outbox.sync()} />
      <Text style={styles.muted}>Última sincronización: {lastSync ? formatCheckDate(new Date(lastSync)) : 'aún no en esta sesión'}</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 20, fontWeight: '700', color: colors.primary },
  muted: { color: colors.muted, textAlign: 'center' },
});
