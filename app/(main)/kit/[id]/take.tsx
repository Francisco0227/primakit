import { useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Notice } from '@/components/Notice';
import { QuantityStepper } from '@/components/QuantityStepper';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { colors, spacing } from '@/constants/theme';
import { useSession } from '@/context/SessionContext';
import { useKit } from '@/hooks/useKit';
import { kitRepository } from '@/repositories';
import { saveErrorMessage } from '@/utils/saveErrorMessage';
import { validateUse } from '@/utils/validateUse';

const reasons = ['Accidente', 'Reemplazo dañado', 'Caducado', 'Otro'];

/** M5 Tomar insumos. Invalid input goes to M5e; valid input is saved and goes to M11. */
export default function TakeScreen() {
  const { id, items, loading } = useKit();
  const { session } = useSession();
  const [itemId, setItemId] = useState<string>();
  const [quantity, setQuantity] = useState(1);
  const [reason, setReason] = useState(reasons[0]);
  const [frap, setFrap] = useState('');
  // Blocks a second tap while saving, so one use is not registered twice.
  const saving = useRef(false);

  const item = items.find((i) => i.id === itemId) ?? items[0];
  if (loading) return <Notice>Cargando insumos...</Notice>;
  if (!item || !session) return <Notice tone="error">Botiquín no encontrado.</Notice>;

  const save = async () => {
    const errors = validateUse({ quantity, available: item.current, reason, frap });
    if (errors.length > 0) {
      router.push({
        pathname: '/kit/[id]/take-error',
        params: { id, item: item.name, quantity, available: item.current, frapMissing: errors.includes('frap_missing') ? '1' : '0' },
      });
      return;
    }
    if (saving.current) return;
    saving.current = true;
    try {
      await kitRepository.saveMovement(
        { kitId: id, itemName: item.name, type: 'uso', quantity, frap: frap.trim(), note: reason },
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
      <Text style={styles.label}>Insumo</Text>
      <View style={styles.chips}>
        {items.map((i) => (
          <Chip key={i.id} label={i.name} selected={i.id === item.id} onPress={() => setItemId(i.id)} />
        ))}
      </View>
      <Text style={styles.label}>Cantidad (disponible: {item.current})</Text>
      <QuantityStepper value={quantity} onChange={setQuantity} min={1} />
      <Text style={styles.label}>Motivo</Text>
      <View style={styles.chips}>
        {reasons.map((r) => (
          <Chip key={r} label={r} selected={r === reason} onPress={() => setReason(r)} />
        ))}
      </View>
      <TextField label="Folio FRAP (obligatorio en accidente)" value={frap} onChangeText={setFrap} placeholder="FRAP 2026-0412" autoCapitalize="characters" />
      <Button title="Guardar" onPress={save} />
      <Notice>Funciona sin señal: se sube solo al recuperar conexión.</Notice>
    </Screen>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 14, fontWeight: '600', color: colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
