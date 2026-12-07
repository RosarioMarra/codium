import { useSyncExternalStore } from 'react';
import type { Announcement, ClassRow, Exercise, Profile, Submission, Workspace } from './types';

/** Tutti i dati dell'app, salvati nel localStorage del browser. */
export interface Data {
  version: 1;
  profile: Profile | null;
  classes: ClassRow[];
  announcements: Announcement[];
  exercises: Exercise[];
  submissions: Submission[];
  workspaces: Workspace[];
}

const KEY = 'codium:data:v1';
const empty = (): Data => ({ version: 1, profile: null, classes: [], announcements: [], exercises: [], submissions: [], workspaces: [] });

function load(): Data {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...empty(), ...(JSON.parse(raw) as Data) };
  } catch {
    /* storage non disponibile o dati corrotti */
  }
  return empty();
}

let state: Data = load();
const listeners = new Set<() => void>();
let saveTimer: ReturnType<typeof setTimeout> | undefined;
export let storageOk = true;

function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      storageOk = true;
    } catch {
      storageOk = false;
    }
  }, 150);
}

// Altre schede dello stesso browser modificano i dati: ricarichiamo
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) {
      state = load();
      listeners.forEach((l) => l());
    }
  });
}

export function getData(): Data {
  return state;
}

export function update(fn: (d: Data) => Data | void) {
  const draft: Data = structuredClone(state);
  const res = fn(draft);
  state = res ?? draft;
  persist();
  listeners.forEach((l) => l());
}

export function replaceAll(d: Data) {
  state = { ...empty(), ...d };
  persist();
  listeners.forEach((l) => l());
}

export function resetAll() {
  replaceAll({ ...empty(), profile: state.profile });
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useData<T>(selector: (d: Data) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state));
}

/* ---------------------------- utilità ---------------------------- */
export const uid = () => crypto.randomUUID();
export const now = () => new Date().toISOString();

export function bestByExercise(subs: Submission[], studentId: string) {
  const out: Record<string, Submission> = {};
  for (const s of subs) {
    if (s.studentId !== studentId) continue;
    const cur = out[s.exerciseId];
    if (!cur || (s.grade ?? s.score) > (cur.grade ?? cur.score)) out[s.exerciseId] = s;
  }
  return out;
}
