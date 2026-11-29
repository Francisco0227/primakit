import { useCallback } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { colors } from '@/constants/theme';
import { useSession } from '@/context/SessionContext';
import { useFocusData } from '@/hooks/useFocusData';
import { useKits } from '@/hooks/useKits';
import { useOutbox } from '@/hooks/useOutbox';
import { kitRepository } from '@/repositories';
import { buildNotifications } from '@/utils/buildNotifications';

const kindColor = { alerta: colors.danger, revision: colors.warning, sync: colors.danger, admin: colors.primary };

/** M10 Notificaciones: built on the phone from kits and the outbox; the admin also sees shrinkage alerts. */
export default function NotificationsScreen() {
  const { session } = useSession();
  const { kits, loading } = useKits();
  const { pending, discarded } = useOutbox();
  const isAdmin = session?.role === 'administrador';
  // The time is taken when the screen is shown. Only the admin asks for /alerts; the rules deny anyone else.
  const load = useCallback(
    async () => ({ now: Date.now(), alerts: isAdmin ? await kitRepository.listAlerts().catch(() => []) : [] }),
    [isAdmin],
  );
  const { data } = useFocusData(load, { now: 0, alerts: [] });

  const notifications = buildNotifications({ kits, pending: pending.length, discarded, now: data.now, alerts: data.alerts });

  return (
    <Screen>
      {loading ? <Notice>Cargando avisos...</Notice> : null}
      {!loading && notifications.length === 0 ? <Notice>Sin avisos: todo en orden.</Notice> : null}
      {notifications.map((n) => (
        <Pressable key={n.id} style={[styles.card, { borderLeftColor: kindColor[n.kind] }]} onPress={() => router.push(n.target as never)}>
          <View style={styles.body}>
            <Text style={styles.title}>{n.title}</Text>
            <Text style={styles.text}>{n.body}</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </Pressable>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.border, borderLeftWidth: 5, padding: 14 },
  body: { flex: 1, gap: 2 },
  title: { fontSize: 16, fontWeight: '600', color: colors.text },
  text: { fontSize: 13, color: colors.muted },
  chevron: { fontSize: 24, color: colors.muted },
});
