import { useState } from "react";
import { Alert, StyleSheet, Text } from "react-native";
import { router } from "expo-router";
import { Button } from "@/components/Button";
import { Screen } from "@/components/Screen";
import { TextField } from "@/components/TextField";
import { colors } from "@/constants/theme";
import { useSession } from "@/context/SessionContext";
import { deviceStore } from "@/lib/deviceStore";
import { parseThrottle, registerFailure, secondsLocked } from "@/utils/securityPolicy";

const THROTTLE_KEY = "primakit_login_throttle";

/** M1 Inicio de sesión with Firebase Auth. Any failure shows the same M1e screen, so it never reveals which accounts exist. */
export default function LoginScreen() {
  const { signIn } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const submit = async () => {
    // Brute-force brake on this phone (Firebase also limits attempts on its server).
    const throttle = parseThrottle(await deviceStore.getItem(THROTTLE_KEY), Date.now());
    const wait = secondsLocked(throttle, Date.now());
    if (wait > 0) {
      Alert.alert("Demasiados intentos", `Espera ${wait} segundos antes de volver a intentarlo.`);
      return;
    }
    try {
      await signIn(email, password);
      await deviceStore.removeItem(THROTTLE_KEY);
      router.replace("/kits");
    } catch {
      await deviceStore.setItem(THROTTLE_KEY, JSON.stringify(registerFailure(throttle, Date.now())));
      router.push({ pathname: "/login-error", params: { email } });
    }
  };

  return (
    <Screen>
      <Text style={styles.title}>Bienvenido</Text>
      <Text style={styles.subtitle}>
        Usa la cuenta que te envió el administrador.
      </Text>
      <TextField
        label="Correo"
        value={email}
        onChangeText={setEmail}
        placeholder="nombre@correo.com"
        autoCapitalize="none"
        keyboardType="email-address"
      />
      <TextField
        label="Contraseña"
        value={password}
        onChangeText={setPassword}
        placeholder="••••••••"
        secureTextEntry
      />
      <Button title="Iniciar sesión" onPress={submit} />
      <Text style={styles.link} onPress={() => router.push("/recover")}>
        ¿Olvidaste tu contraseña?
      </Text>
      <Text style={styles.note}>
        El primer inicio de sesión requiere internet.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 28, fontWeight: "800", color: colors.primary },
  subtitle: { fontSize: 15, color: colors.muted },
  link: {
    color: colors.primary,
    fontWeight: "600",
    textAlign: "center",
    padding: 8,
  },
  note: { color: colors.muted, fontSize: 13, textAlign: "center" },
});
