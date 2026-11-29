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
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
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

// The role comes from /users/{uid}, written only by the admin; the Security Rules enforce the same profile (R2).
async function loadSession(user: User): Promise<Session | null> {
  try {
    const profile = (await getDoc(doc(db, "users", user.uid))).data();
    if (profile?.active !== true || !ROLES.includes(profile.role)) return null;
    return { uid: user.uid, email: user.email ?? "", name: profile.name ?? "", role: profile.role };
  } catch {
    // The rules deny the read for accounts without an active profile.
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
