import { useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { colors, spacing } from '@/constants/theme';
import { useSession } from '@/context/SessionContext';
import { useKits } from '@/hooks/useKits';
import { kitRepository } from '@/repositories';
import { saveErrorMessage } from '@/utils/saveErrorMessage';

const types = ['Acceso sospechoso', 'Botiquín dañado', 'Otro'];
const MAX_DESCRIPTION = 500;

/** M7 Reportar problema. Writes to /reports, which only the admin can read. */
export default function ReportScreen() {
  const { kitId } = useLocalSearchParams<{ kitId?: string }>();
  const { kits, loading } = useKits();
  const { session } = useSession();
  const [type, setType] = useState(types[0]);
  const [chosenKit, setChosenKit] = useState(kitId);
  const [description, setDescription] = useState('');
  const saving = useRef(false);

  if (loading) return <Notice>Cargando botiquines...</Notice>;
  const selectedKit = kits.find((k) => k.id === chosenKit)?.id ?? kits[0]?.id;

  const send = async () => {
    const text = description.trim();
    if (!text || text.length > MAX_DESCRIPTION) {
      Alert.alert('Revisa la descripción', `Escribe qué pasó (máximo ${MAX_DESCRIPTION} caracteres).`);
      return;
    }
    if (!session || !selectedKit || saving.current) return;
    saving.current = true;
    try {
      await kitRepository.saveReport({ kitId: selectedKit, type, description: text }, session);
      router.replace({ pathname: '/saved', params: { kitId: selectedKit } });
    } catch (error) {
      Alert.alert('No se pudo enviar', saveErrorMessage(error));
    } finally {
      saving.current = false;
    }
  };

  return (
    <Screen>
      <Text style={styles.label}>Tipo de problema</Text>
      <View style={styles.chips}>
        {types.map((t) => (
          <Chip key={t} label={t} selected={t === type} onPress={() => setType(t)} />
        ))}
      </View>
      <Text style={styles.label}>Botiquín</Text>
      <View style={styles.chips}>
        {kits.map((k) => (
          <Chip key={k.id} label={`${k.id} · ${k.name}`} selected={k.id === selectedKit} onPress={() => setChosenKit(k.id)} />
        ))}
      </View>
      <TextField label="Descripción" value={description} onChangeText={setDescription} placeholder="El candado estaba abierto y faltan gasas" multiline maxLength={MAX_DESCRIPTION} style={styles.multiline} />
      <Button title="Enviar reporte" onPress={send} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 14, fontWeight: '600', color: colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  multiline: { minHeight: 100, textAlignVertical: 'top', paddingTop: 12 },
});
