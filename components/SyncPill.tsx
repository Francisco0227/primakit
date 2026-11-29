import { Pressable, StyleSheet, Text } from 'react-native';
import { router } from 'expo-router';
import { colors } from '@/constants/theme';
import { useOutbox } from '@/hooks/useOutbox';

/** Sync indicator with the real queue state; taps through to the Sincronización screen (M9). */
export function SyncPill() {
  const { pending, syncing } = useOutbox();
  const waiting = pending.length > 0;
  const label = syncing ? 'Sincronizando…' : waiting ? `${pending.length} pendientes` : 'Sincronizado';

  return (
    <Pressable onPress={() => router.push('/sync')} style={[styles.pill, waiting && styles.offline]}>
      <Text style={[styles.text, waiting && styles.textOffline]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.successBg },
  offline: { backgroundColor: colors.warningBg },
  text: { fontSize: 12, fontWeight: '600', color: colors.success },
  textOffline: { color: colors.warning },
});
