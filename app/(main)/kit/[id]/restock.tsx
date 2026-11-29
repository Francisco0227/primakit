import { useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Notice } from '@/components/Notice';
import { QuantityStepper } from '@/components/QuantityStepper';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { canRestock } from '@/constants/roles';
import { colors, spacing } from '@/constants/theme';
import { useSession } from '@/context/SessionContext';
import { useKit } from '@/hooks/useKit';
import { kitRepository } from '@/repositories';
import { saveErrorMessage } from '@/utils/saveErrorMessage';
import { validateRestock, type RestockError } from '@/utils/validateRestock';

const errorMessages: Record<RestockError, string> = {
  invalid_quantity: 'La cantidad debe ser un número entero mayor a 0.',
  invalid_expiry: 'Escribe la caducidad como MM/AAAA, por ejemplo 08/2027.',
  expired: 'Ese insumo ya está caducado: no lo guardes en el botiquín.',
};

/** M6 Reponer insumos. A role without permission is sent to M6e (the server would reject it too). */
export default function RestockScreen() {
  const { id, items, loading } = useKit();
  const { session } = useSession();
  const [itemId, setItemId] = useState<string>();
  const [quantity, setQuantity] = useState(1);
  const [expiry, setExpiry] = useState('');
  const saving = useRef(false);

  const item = items.find((i) => i.id === itemId) ?? items[0];
  if (loading) return <Notice>Cargando insumos...</Notice>;
  if (!item) return <Notice tone="error">Botiquín no encontrado.</Notice>;

  const save = async () => {
    if (!session || !canRestock(session.role)) {
      router.replace({ pathname: '/kit/[id]/not-allowed', params: { id } });
      return;
    }
    const now = new Date();
    const errors = validateRestock({ quantity, expiry, today: { year: now.getFullYear(), month: now.getMonth() + 1 } });
    if (errors.length > 0) {
      Alert.alert('Revisa los datos', errors.map((e) => errorMessages[e]).join('\n'));
      return;
    }
    if (saving.current) return;
    saving.current = true;
    try {
      await kitRepository.saveMovement(
        { kitId: id, itemName: item.name, type: 'reposicion', quantity, expiry: expiry.replace(/\s/g, '') },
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
      <Text style={styles.label}>
        Cantidad a agregar (actual: {item.current} · mín: {item.min})
      </Text>
      <QuantityStepper value={quantity} onChange={setQuantity} min={1} />
      <TextField label="Fecha de caducidad" value={expiry} onChangeText={setExpiry} placeholder="MM / AAAA" />
      <Notice>Recomendado: haz un conteo después de reponer.</Notice>
      <Button title="Guardar reposición" onPress={save} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 14, fontWeight: '600', color: colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
