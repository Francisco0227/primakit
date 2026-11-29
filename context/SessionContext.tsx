import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  type User,
} from "firebase/auth";
import { doc, getDocFromServer } from "firebase/firestore";
import { deviceStore } from "@/lib/deviceStore";
import { auth, db } from "@/lib/firebase";
import { clearOfflineCache } from "@/repositories/cachedKitRepository";
import { withTimeout } from "@/services/outbox";
import type { Role } from "@/types";

interface Session {
  uid: string;
  email: string;
  name: string;
  role: Role;
}

interface SessionContextValue {
  session: Session | null;
  /** True while the stored session is being restored at startup. */
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

const ROLES: Role[] = ["voluntario", "paramedico", "administrador"];
const PROFILE_KEY = "primakit_profile";
const OFFLINE_CODES = ["unavailable", "deadline-exceeded"];

async function readSavedProfile(): Promise<Session | null> {
  try {
    return JSON.parse((await deviceStore.getItem(PROFILE_KEY)) ?? "null");
  } catch {
    return null;
  }
}

/** Removes what this account left on the phone: saved profile and offline copies (pending records stay). */
async function forgetDevice() {
  await deviceStore.removeItem(PROFILE_KEY);
  await clearOfflineCache(deviceStore);
}

// The role comes from /users/{uid}, written only by the admin; the Security Rules enforce the same profile (R2).
async function loadSession(user: User): Promise<Session | null> {
  try {
    const profile = (await withTimeout(getDocFromServer(doc(db, "users", user.uid)), 8000)).data();
    if (profile?.active !== true || !ROLES.includes(profile.role)) {
      await forgetDevice();
      return null;
    }
    const session = { uid: user.uid, email: user.email ?? "", name: profile.name ?? "", role: profile.role };
    await deviceStore.setItem(PROFILE_KEY, JSON.stringify(session));
    return session;
  } catch (error) {
    // Without signal: reuse the last profile the server confirmed for this same account.
    // It only decides what the screens show; the Security Rules still check the real role on every upload.
    if (OFFLINE_CODES.includes((error as { code?: string }).code ?? "")) {
      const saved = await readSavedProfile();
      if (saved?.uid === user.uid && ROLES.includes(saved.role)) return saved;
    }
    // The rules deny the read for accounts without an active profile.
    await forgetDevice();
    return null;
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  // Restores the session saved on the phone when the app starts.
  useEffect(
    () =>
      onAuthStateChanged(auth, async (user) => {
        const restored = user ? await loadSession(user) : null;
        if (user && !restored) await firebaseSignOut(auth);
        setSession(restored);
        setLoading(false);
      }),
    [],
  );

  const value = useMemo<SessionContextValue>(
    () => ({
      session,
      loading,
      signIn: async (email, password) => {
        const { user } = await signInWithEmailAndPassword(
          auth,
          email.trim(),
          password,
        );
        const next = await loadSession(user);
        if (!next) {
          await firebaseSignOut(auth);
          throw new Error("Account has no active profile");
        }
        setSession(next);
      },
      signOut: async () => {
        await forgetDevice();
        await firebaseSignOut(auth);
        setSession(null);
      },
    }),
    [session, loading],
  );

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used inside <SessionProvider>");
  return ctx;
}
