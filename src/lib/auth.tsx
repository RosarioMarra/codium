import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  GoogleAuthProvider, createUserWithEmailAndPassword, onAuthStateChanged, sendEmailVerification,
  sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup, signOut, updateProfile, type User,
} from 'firebase/auth';
import { doc, getDoc, onSnapshot, serverTimestamp, setDoc, updateDoc, type Timestamp } from 'firebase/firestore';
import { auth, db } from './firebase';
import { setSettings } from './settings';
import { acceptInvites, acceptTeacherInvites } from './school';

export type Role = 'student' | 'teacher' | 'master';

export interface Profile {
  uid: string;
  name: string;
  email: string;
  photo: string | null;
  role: Role;
  school: string;
  /** richiesta di diventare docente in attesa di approvazione */
  teacherRequest: 'pending' | 'rejected' | null;
  createdAt?: Timestamp;
}

interface AuthState {
  user: User | null;
  profile: Profile | null;
  /** true finché non si conosce lo stato di accesso */
  loading: boolean;
  /** l'utente è entrato ma non ha ancora completato il profilo */
  needsProfile: boolean;
  isTeacher: boolean;
  isMaster: boolean;
}

const Ctx = createContext<AuthState>({ user: null, profile: null, loading: true, needsProfile: false, isTeacher: false, isMaster: false });

export const useAuth = () => useContext(Ctx);

export const emailOf = (u: User) => (u.email ?? '').toLowerCase();

/** Ruolo più alto che l'utente può assumere da solo (email autorizzata da un master). */
async function preauthorizedRole(u: User): Promise<Role> {
  if (!u.emailVerified || !u.email) return 'student';
  const e = emailOf(u);
  try {
    if ((await getDoc(doc(db, 'masterEmails', e))).exists()) return 'master';
  } catch { /* nessun permesso: non autorizzato */ }
  try {
    if ((await getDoc(doc(db, 'teacherEmails', e))).exists()) return 'teacher';
  } catch { /* idem */ }
  return 'student';
}

const RANK: Record<Role, number> = { student: 0, teacher: 1, master: 2 };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ user: null, profile: null, loading: true, needsProfile: false, isTeacher: false, isMaster: false });

  useEffect(() => {
    let offProfile = () => {};
    const off = onAuthStateChanged(auth, (u) => {
      offProfile();
      if (!u) {
        setState({ user: null, profile: null, loading: false, needsProfile: false, isTeacher: false, isMaster: false });
        return;
      }
      let checked = false;
      offProfile = onSnapshot(
        doc(db, 'users', u.uid),
        (snap) => {
          const p = snap.exists() ? (snap.data() as Profile) : null;
          setState({
            user: u, profile: p, loading: false, needsProfile: !p,
            isTeacher: p?.role === 'teacher' || p?.role === 'master', isMaster: p?.role === 'master',
          });
          if (p) {
            setSettings({ userName: p.name });
            if (!checked && !snap.metadata.fromCache) {
              checked = true;
              void afterLogin(u, p);
            }
          }
        },
        () => setState((s) => ({ ...s, user: u, loading: false })),
      );
    });
    return () => {
      off();
      offProfile();
    };
  }, []);

  return <Ctx.Provider value={state}>{children}</Ctx.Provider>;
}

/** Dopo l'accesso: promozione automatica se autorizzato e inviti alle classi. */
async function afterLogin(u: User, p: Profile) {
  try {
    const r = await preauthorizedRole(u);
    if (RANK[r] > RANK[p.role]) await updateDoc(doc(db, 'users', u.uid), { role: r, teacherRequest: null });
  } catch { /* ignora */ }
  try {
    await acceptInvites(u, p);
  } catch { /* ignora */ }
  try {
    const fresh = await getDoc(doc(db, 'users', u.uid));
    await acceptTeacherInvites(u, (fresh.data() as Profile | undefined) ?? p);
  } catch { /* ignora */ }
}

// ---------- azioni ----------
export async function loginWithGoogle() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  await signInWithPopup(auth, provider);
}

export async function loginWithEmail(email: string, password: string) {
  await signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function registerWithEmail(name: string, email: string, password: string) {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await updateProfile(cred.user, { displayName: name.trim() });
  try {
    await sendEmailVerification(cred.user);
  } catch { /* può essere reinviata dopo */ }
}

export const resendVerification = async () => auth.currentUser && sendEmailVerification(auth.currentUser);
export const resetPassword = (email: string) => sendPasswordResetEmail(auth, email.trim());
export const logout = () => signOut(auth);

/** Crea il profilo al primo accesso. */
export async function createProfile(input: { name: string; school: string; wantsTeacher: boolean }) {
  const u = auth.currentUser;
  if (!u) throw new Error('Accesso non effettuato');
  await u.reload().catch(() => {});
  await u.getIdToken(true).catch(() => {});
  const pre = await preauthorizedRole(u);
  const profile: Omit<Profile, 'createdAt'> & { createdAt: unknown } = {
    uid: u.uid,
    name: input.name.trim(),
    email: emailOf(u),
    photo: u.photoURL,
    role: pre,
    school: input.school.trim(),
    teacherRequest: input.wantsTeacher && pre === 'student' ? 'pending' : null,
    createdAt: serverTimestamp(),
  };
  await setDoc(doc(db, 'users', u.uid), profile);
}

export async function updateMyProfile(patch: Partial<Pick<Profile, 'name' | 'school' | 'teacherRequest'>>) {
  const u = auth.currentUser;
  if (!u) return;
  await updateDoc(doc(db, 'users', u.uid), patch);
}

export function authError(e: unknown): string {
  const code = (e as { code?: string }).code ?? '';
  const map: Record<string, string> = {
    'auth/invalid-credential': 'Email o password non corretti.',
    'auth/wrong-password': 'Password non corretta.',
    'auth/user-not-found': 'Nessun account con questa email.',
    'auth/email-already-in-use': 'Esiste già un account con questa email: accedi.',
    'auth/weak-password': 'La password deve avere almeno 6 caratteri.',
    'auth/invalid-email': 'Indirizzo email non valido.',
    'auth/popup-closed-by-user': 'Finestra di accesso chiusa.',
    'auth/cancelled-popup-request': 'Finestra di accesso chiusa.',
    'auth/popup-blocked': 'Il browser ha bloccato la finestra di accesso: consenti i popup per questo sito.',
    'auth/too-many-requests': 'Troppi tentativi: riprova tra qualche minuto.',
    'auth/network-request-failed': 'Connessione assente o instabile.',
    'auth/operation-not-allowed': 'Questo metodo di accesso non è ancora attivo. Contatta l’amministratore.',
    'auth/configuration-not-found': 'L’accesso non è ancora configurato. Contatta l’amministratore.',
    'auth/unauthorized-domain': 'Questo sito non è autorizzato per l’accesso. Contatta l’amministratore.',
    'permission-denied': 'Operazione non consentita.',
  };
  return map[code] ?? (e as Error).message ?? 'Errore imprevisto';
}
