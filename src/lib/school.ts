import { useEffect, useState } from 'react';
import {
  arrayRemove, arrayUnion, collection, deleteDoc, deleteField, doc, getDoc, getDocs, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where, writeBatch,
  type DocumentData, type Query, type Timestamp,
} from 'firebase/firestore';
import { ref, set as rtSet, update as rtUpdate } from 'firebase/database';
import type { User } from 'firebase/auth';
import { auth, db, rtdb } from './firebase';
import type { Profile, Role } from './auth';
import type { WsFile } from './collab';

// ---------- tipi ----------
export interface ClassRoom {
  id: string;
  name: string;
  subject: string;
  section: string;
  schoolYear: string;
  description: string;
  /** docente che ha creato la classe (proprietario) */
  teacherId: string;
  teacherName: string;
  /** tutti i docenti della classe, proprietario compreso (assente nelle classi create prima dei co-docenti) */
  teacherIds?: string[];
  /** co-docenti aggiunti dal proprietario */
  coTeachers?: Record<string, { name: string; email: string }>;
  joinCode: string;
  color: string;
  archived: boolean;
  createdAt?: Timestamp;
}
export interface Member { uid: string; name: string; email: string; photo: string | null; via: 'code' | 'invite'; joinedAt?: Timestamp }
export interface Invite { id: string; classId: string; className: string; email: string; teacherId: string; teacherName: string; createdAt?: Timestamp }
export interface LessonSession {
  id: string;
  classId: string;
  title: string;
  language: string;
  mode: 'view' | 'edit';
  active: boolean;
  teacherId: string;
  teacherName: string;
  startedAt?: Timestamp;
  endedAt?: Timestamp;
}
export interface Material {
  id: string;
  title: string;
  description: string;
  kind: 'lezione' | 'esercizio' | 'esempio';
  language: string;
  entry: string | null;
  files: WsFile[];
  createdAt?: Timestamp;
}
export interface TeacherInvite { id: string; classId: string; className: string; email: string; invitedBy: string; invitedByName: string; createdAt?: Timestamp }
export interface MyClassRef { id: string; name: string; teacherName: string; joinedAt?: Timestamp }

export const CLASS_COLORS = ['#7c7ff5', '#22c55e', '#f97316', '#06b6d4', '#ec4899', '#eab308', '#a855f7', '#ef4444'];

const uidOrThrow = () => {
  const u = auth.currentUser;
  if (!u) throw new Error('Accesso non effettuato');
  return u.uid;
};

const withId = <T,>(d: { id: string; data: () => DocumentData }) => ({ id: d.id, ...d.data() }) as T;

/** Docenti della classe (proprietario + co-docenti). */
export const classTeacherIds = (c: Pick<ClassRoom, 'teacherId' | 'teacherIds'>) => c.teacherIds?.length ? c.teacherIds : [c.teacherId];
export const teachesClass = (c: Pick<ClassRoom, 'teacherId' | 'teacherIds'>, uid?: string | null) => !!uid && classTeacherIds(c).includes(uid);

// ---------- hook generici ----------
export function useQuery<T>(q: Query | null, deps: unknown[]): { data: T[]; loading: boolean; error: string | null } {
  const [s, setS] = useState<{ data: T[]; loading: boolean; error: string | null }>({ data: [], loading: Boolean(q), error: null });
  useEffect(() => {
    if (!q) return setS({ data: [], loading: false, error: null });
    setS((p) => ({ ...p, loading: true }));
    return onSnapshot(
      q,
      (snap) => setS({ data: snap.docs.map((d) => withId<T>(d)), loading: false, error: null }),
      (e) => setS({ data: [], loading: false, error: e.message }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return s;
}

export function useDoc<T>(path: string | null): { data: T | null; loading: boolean; error: string | null } {
  const [s, setS] = useState<{ data: T | null; loading: boolean; error: string | null }>({ data: null, loading: Boolean(path), error: null });
  useEffect(() => {
    if (!path) return setS({ data: null, loading: false, error: null });
    setS((p) => ({ ...p, loading: true }));
    return onSnapshot(
      doc(db, path),
      (snap) => setS({ data: snap.exists() ? withId<T>(snap) : null, loading: false, error: null }),
      (e) => setS({ data: null, loading: false, error: e.code === 'permission-denied' ? 'denied' : e.message }),
    );
  }, [path]);
  return s;
}

// ---------- codici ----------
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const randomCode = (n = 6) => Array.from(crypto.getRandomValues(new Uint32Array(n)), (x) => CODE_CHARS[x % CODE_CHARS.length]).join('');
export const normalizeCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

async function reserveCode(classId: string, className: string, teacherName: string): Promise<string> {
  const teacherId = uidOrThrow();
  for (let i = 0; i < 6; i++) {
    const code = randomCode();
    try {
      await setDoc(doc(db, 'joinCodes', code), { classId, className, teacherName, teacherId, createdAt: serverTimestamp() });
      return code;
    } catch (e) {
      if ((e as { code?: string }).code !== 'permission-denied') throw e;
      // codice già usato: ne proviamo un altro
    }
  }
  throw new Error('Impossibile generare un codice classe');
}

// ---------- classi (docente) ----------
export async function createClass(input: Pick<ClassRoom, 'name' | 'subject' | 'section' | 'schoolYear' | 'description'>, teacherName: string) {
  const teacherId = uidOrThrow();
  const ref_ = doc(collection(db, 'classes'));
  const color = CLASS_COLORS[Math.floor(Math.random() * CLASS_COLORS.length)];
  await setDoc(ref_, { ...input, teacherId, teacherName, teacherIds: [teacherId], coTeachers: {}, joinCode: '', color, archived: false, createdAt: serverTimestamp() });
  const code = await reserveCode(ref_.id, input.name, teacherName);
  await updateDoc(ref_, { joinCode: code });
  return ref_.id;
}

export const updateClass = (id: string, patch: Partial<Omit<ClassRoom, 'id' | 'teacherId' | 'teacherIds' | 'coTeachers'>>) => updateDoc(doc(db, 'classes', id), patch);

export async function regenerateCode(c: ClassRoom) {
  const code = await reserveCode(c.id, c.name, c.teacherName);
  await updateDoc(doc(db, 'classes', c.id), { joinCode: code });
  if (c.joinCode) await deleteDoc(doc(db, 'joinCodes', c.joinCode)).catch(() => {});
  return code;
}

export async function deleteClass(c: ClassRoom) {
  const sub = async (name: string) => (await getDocs(collection(db, 'classes', c.id, name))).docs;
  const docs = [...(await sub('members')), ...(await sub('sessions')), ...(await sub('materials'))];
  const invites = [
    ...(await getDocs(query(collection(db, 'invites'), where('classId', '==', c.id)))).docs,
    ...(await getDocs(teacherInvitesQuery(c.id))).docs,
  ];
  for (let i = 0; i < docs.length + invites.length; i += 400) {
    const b = writeBatch(db);
    [...docs, ...invites].slice(i, i + 400).forEach((d) => b.delete(d.ref));
    await b.commit();
  }
  if (c.joinCode) await deleteDoc(doc(db, 'joinCodes', c.joinCode)).catch(() => {});
  await deleteDoc(doc(db, 'classes', c.id));
}

export const teacherClassesQuery = (uid: string) => query(collection(db, 'classes'), where('teacherId', '==', uid));
export const coTaughtClassesQuery = (uid: string) => query(collection(db, 'classes'), where('teacherIds', 'array-contains', uid));

/** Classi in cui l'utente insegna: create da lui o in cui è co-docente. */
export function useTeacherClasses(uid: string | null | undefined) {
  const own = useQuery<ClassRoom>(uid ? teacherClassesQuery(uid) : null, [uid]);
  const co = useQuery<ClassRoom>(uid ? coTaughtClassesQuery(uid) : null, [uid]);
  const map = new Map<string, ClassRoom>();
  [...own.data, ...co.data].forEach((c) => map.set(c.id, c));
  // un errore sulle classi condivise non deve nascondere quelle proprie
  return { data: [...map.values()], loading: own.loading || co.loading, error: own.error };
}
export const allClassesQuery = () => collection(db, 'classes');
export const membersQuery = (cid: string) => collection(db, 'classes', cid, 'members');
export const invitesQuery = (cid: string) => query(collection(db, 'invites'), where('classId', '==', cid));
export const teacherInvitesQuery = (cid: string) => query(collection(db, 'teacherInvites'), where('classId', '==', cid));
export const sessionsQuery = (cid: string) => collection(db, 'classes', cid, 'sessions');
export const activeSessionsQuery = (cid: string) => query(collection(db, 'classes', cid, 'sessions'), where('active', '==', true));
export const materialsQuery = (cid: string) => collection(db, 'classes', cid, 'materials');
export const myClassesQuery = (uid: string) => collection(db, 'users', uid, 'classes');

export const removeMember = (cid: string, uid: string) => deleteDoc(doc(db, 'classes', cid, 'members', uid));

/** Invita studenti tramite email (anche un elenco incollato). */
export async function inviteEmails(c: ClassRoom, raw: string) {
  const emails = [...new Set(raw.toLowerCase().split(/[\s,;]+/).map((s) => s.trim()).filter((s) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s)))];
  const teacherId = uidOrThrow();
  let ok = 0;
  for (const email of emails) {
    try {
      await setDoc(doc(db, 'invites', `${c.id}_${email}`), {
        classId: c.id, className: c.name, email, teacherId, teacherName: c.teacherName, createdAt: serverTimestamp(),
      });
      ok++;
    } catch { /* già invitato */ }
  }
  return { ok, total: emails.length };
}

export const cancelInvite = (id: string) => deleteDoc(doc(db, 'invites', id));

// ---------- co-docenti ----------
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Il proprietario aggiunge un altro docente alla classe: entra al suo prossimo accesso all'area personale. */
export async function inviteCoTeacher(c: ClassRoom, rawEmail: string, myName: string) {
  const email = rawEmail.trim().toLowerCase();
  if (!EMAIL_RE.test(email)) throw new Error('Email non valida');
  if (Object.values(c.coTeachers ?? {}).some((t) => t.email === email)) throw new Error('Questo docente fa già parte della classe');
  const uid = uidOrThrow();
  if (auth.currentUser?.email?.toLowerCase() === email) throw new Error('Sei già docente di questa classe');
  // le classi create prima dei co-docenti non hanno ancora l'elenco dei docenti
  if (!c.teacherIds?.length) await updateDoc(doc(db, 'classes', c.id), { teacherIds: [c.teacherId], coTeachers: c.coTeachers ?? {} });
  await setDoc(doc(db, 'teacherInvites', `${c.id}_${email}`), {
    classId: c.id, className: c.name, email, invitedBy: uid, invitedByName: myName, createdAt: serverTimestamp(),
  });
}
export const cancelTeacherInvite = (id: string) => deleteDoc(doc(db, 'teacherInvites', id));

/** Toglie un co-docente dalla classe (o il co-docente lascia la classe). */
export async function removeCoTeacher(classId: string, uid: string) {
  await updateDoc(doc(db, 'classes', classId), { teacherIds: arrayRemove(uid), [`coTeachers.${uid}`]: deleteField() });
}

/** Un docente accetta gli inviti come co-docente ricevuti sulla sua email. */
export async function acceptTeacherInvites(u: User, p: Profile) {
  if (!u.emailVerified || !u.email || (p.role !== 'teacher' && p.role !== 'master')) return [];
  const snap = await getDocs(query(collection(db, 'teacherInvites'), where('email', '==', u.email.toLowerCase())));
  const joined: string[] = [];
  for (const d of snap.docs) {
    const inv = withId<TeacherInvite>(d);
    try {
      await updateDoc(doc(db, 'classes', inv.classId), {
        teacherIds: arrayUnion(u.uid),
        [`coTeachers.${u.uid}`]: { name: p.name, email: p.email },
      });
      joined.push(inv.className);
    } catch { /* classe eliminata o invito non più valido */ }
    await deleteDoc(d.ref).catch(() => {});
  }
  return joined;
}

// ---------- studenti ----------
async function addMembership(classId: string, p: Profile, via: 'code' | 'invite', code?: string) {
  const u = uidOrThrow();
  const data: Record<string, unknown> = { uid: u, name: p.name, email: p.email, photo: p.photo ?? null, via, joinedAt: serverTimestamp() };
  if (via === 'code') data.code = code;
  await setDoc(doc(db, 'classes', classId, 'members', u), data);
  const c = (await getDoc(doc(db, 'classes', classId))).data() as ClassRoom | undefined;
  await setDoc(doc(db, 'users', u, 'classes', classId), { name: c?.name ?? '', teacherName: c?.teacherName ?? '', joinedAt: serverTimestamp() });
  return c;
}

/** Lo studente entra in una classe con il codice. */
export async function joinWithCode(raw: string, p: Profile) {
  const code = normalizeCode(raw);
  if (code.length < 4) throw new Error('Codice non valido');
  const jc = await getDoc(doc(db, 'joinCodes', code));
  if (!jc.exists()) throw new Error('Nessuna classe con questo codice');
  const { classId } = jc.data() as { classId: string };
  if ((jc.data() as { teacherId: string }).teacherId === p.uid) throw new Error('Sei il docente di questa classe');
  const c = await addMembership(classId, p, 'code', code);
  return { classId, name: c?.name ?? '' };
}

/** Accetta automaticamente gli inviti ricevuti via email. */
export async function acceptInvites(u: User, p: Profile) {
  if (!u.emailVerified || !u.email) return [];
  const snap = await getDocs(query(collection(db, 'invites'), where('email', '==', u.email.toLowerCase())));
  const joined: string[] = [];
  for (const d of snap.docs) {
    const inv = withId<Invite>(d);
    try {
      await addMembership(inv.classId, p, 'invite');
      joined.push(inv.className);
    } catch { /* classe eliminata */ }
    await deleteDoc(d.ref).catch(() => {});
  }
  return joined;
}

export async function leaveClass(cid: string) {
  const u = uidOrThrow();
  await deleteDoc(doc(db, 'classes', cid, 'members', u)).catch(() => {});
  await deleteDoc(doc(db, 'users', u, 'classes', cid));
}

// ---------- lezioni live ----------
/** Il docente avvia una lezione: documento in Firestore + stanza in tempo reale. */
export async function createLesson(c: ClassRoom, input: { title: string; language: string; mode: 'view' | 'edit' }) {
  const teacherId = uidOrThrow();
  const sref = doc(collection(db, 'classes', c.id, 'sessions'));
  // studenti + gli altri docenti della classe, che possono seguire la lezione
  const members = [...(await getDocs(membersQuery(c.id))).docs.map((d) => d.id), ...classTeacherIds(c).filter((t) => t !== teacherId)];
  const me = await getDoc(doc(db, 'users', teacherId)).catch(() => null);
  const teacherName = (me?.data() as Profile | undefined)?.name ?? c.teacherName;
  await rtSet(ref(rtdb, `rooms/${sref.id}/meta`), {
    teacher: teacherId, classId: c.id, mode: input.mode, active: true,
    members: Object.fromEntries(members.map((m) => [m, true])),
  });
  await setDoc(sref, {
    classId: c.id, title: input.title, language: input.language, mode: input.mode, active: true,
    teacherId, teacherName, startedAt: serverTimestamp(),
  });
  return sref.id;
}

/** Tiene allineato l'elenco degli studenti ammessi alla stanza (chi entra a lezione iniziata). */
export function syncLessonMembers(classId: string, sessionId: string) {
  let students: string[] = [];
  let teachers: string[] = [];
  const push = () => {
    const me = auth.currentUser?.uid;
    const all = [...students, ...teachers.filter((t) => t !== me)];
    void rtSet(ref(rtdb, `rooms/${sessionId}/meta/members`), Object.fromEntries(all.map((id) => [id, true]))).catch(() => {});
  };
  const off1 = onSnapshot(membersQuery(classId), (snap) => { students = snap.docs.map((d) => d.id); push(); }, () => {});
  const off2 = onSnapshot(doc(db, 'classes', classId), (snap) => {
    if (snap.exists()) { teachers = classTeacherIds(snap.data() as ClassRoom); push(); }
  }, () => {});
  return () => { off1(); off2(); };
}

export async function setLessonMode(classId: string, sessionId: string, mode: 'view' | 'edit') {
  await rtUpdate(ref(rtdb, `rooms/${sessionId}/meta`), { mode });
  await updateDoc(doc(db, 'classes', classId, 'sessions', sessionId), { mode }).catch(() => {});
}

export async function endLesson(classId: string, sessionId: string) {
  await rtUpdate(ref(rtdb, `rooms/${sessionId}/meta`), { active: false }).catch(() => {});
  await updateDoc(doc(db, 'classes', classId, 'sessions', sessionId), { active: false, endedAt: serverTimestamp() }).catch(() => {});
}

export async function getLesson(classId: string, sessionId: string) {
  const s = await getDoc(doc(db, 'classes', classId, 'sessions', sessionId));
  return s.exists() ? withId<LessonSession>(s) : null;
}

// ---------- materiali ----------
export async function addMaterial(classId: string, m: Omit<Material, 'id' | 'createdAt'>) {
  const size = JSON.stringify(m.files).length;
  if (size > 900_000) throw new Error('Progetto troppo grande per essere pubblicato (max ~900 KB di testo)');
  const r = doc(collection(db, 'classes', classId, 'materials'));
  await setDoc(r, { ...m, createdAt: serverTimestamp() });
  return r.id;
}
export const deleteMaterial = (classId: string, id: string) => deleteDoc(doc(db, 'classes', classId, 'materials', id));

// ---------- amministrazione (master) ----------
export const usersQuery = () => collection(db, 'users');
export const masterEmailsQuery = () => collection(db, 'masterEmails');
export const teacherEmailsQuery = () => collection(db, 'teacherEmails');

export async function setUserRole(uid: string, role: Role) {
  await updateDoc(doc(db, 'users', uid), { role, teacherRequest: null });
}
export const rejectTeacher = (uid: string) => updateDoc(doc(db, 'users', uid), { teacherRequest: 'rejected' });

/** Autorizza in anticipo un'email come docente o master (vale anche per chi non è ancora iscritto). */
export async function authorizeEmail(kind: 'teacher' | 'master', rawEmail: string, note: string) {
  const email = rawEmail.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Email non valida');
  await setDoc(doc(db, kind === 'master' ? 'masterEmails' : 'teacherEmails', email), { note, addedBy: uidOrThrow(), createdAt: serverTimestamp() });
  // se l'utente è già iscritto, lo promuoviamo subito
  const existing = await getDocs(query(collection(db, 'users'), where('email', '==', email)));
  for (const d of existing.docs) {
    const r = (d.data() as Profile).role;
    if (kind === 'master' || r === 'student') await setUserRole(d.id, kind);
  }
  return existing.size;
}
export const revokeEmail = (kind: 'teacher' | 'master', email: string) => deleteDoc(doc(db, kind === 'master' ? 'masterEmails' : 'teacherEmails', email));

export function tsDate(t?: Timestamp | null) {
  return t?.toDate?.() ?? null;
}
export function fmtDate(t?: Timestamp | null, withTime = false) {
  const d = tsDate(t);
  if (!d) return '—';
  return d.toLocaleString('it-IT', withTime ? { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: 'short', year: 'numeric' });
}
