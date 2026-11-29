import { Alert } from 'react-native';
import { router } from 'expo-router';
import { Button } from '@/components/Button';
import { Row } from '@/components/Row';
import { Screen } from '@/components/Screen';
import { roleLabels } from '@/constants/roles';
import { useSession } from '@/context/SessionContext';
import { useOutbox } from '@/hooks/useOutbox';

/** Cuenta: the signed-in user's email and role, a shortcut to Sincronización, and sign-out. */
export default function AccountScreen() {
  const { session, signOut } = useSession();
  const { pending } = useOutbox();

  const leave = async () => {
    // Pending records can only be uploaded by their author; signing out now would lose them.
    if (pending.length > 0) {
      Alert.alert('Tienes registros sin subir', `Conéctate a internet y espera a que se suban los ${pending.length} pendientes antes de cerrar sesión.`);
      return;
    }
    await signOut();
    router.replace('/login');
  };

  return (
    <Screen>
      <Row label="Correo" value={session?.email ?? ''} />
      <Row label="Rol" value={session ? roleLabels[session.role] : ''} />
      <Button title="Sincronización" variant="secondary" onPress={() => router.push('/sync')} />
      <Button title="Cerrar sesión" variant="danger" onPress={leave} />
    </Screen>
  );
}
