import { useSyncExternalStore } from 'react';
import { idbDel, idbGet, idbSet } from './db';
import { starterFor, type TemplateFile } from './templates';
import { getLanguage } from './languages';

export type ProjectKind = 'browser' | 'disk';

export interface LessonLink { classId: string; sessionId: string; className: string }

export interface ProjectMeta {
  id: string;
  name: string;
  language: string;
  kind: ProjectKind;
  createdAt: string;
  updatedAt: string;
  /** progetto aperto da una sessione live di qualcun altro */
  live?: boolean;
  /** codice della sessione live/lezione avviata da questo progetto */
  liveRoom?: string;
  /** lezione di classe (online) collegata al progetto */
  lesson?: LessonLink;
}

export interface ProjectData {
  files: TemplateFile[];
  dirs: string[];
  entry: string | null;
  /** stato CRDT (Yjs) in base64 */
  yState?: string;
  openTabs?: string[];
  active?: string | null;
  stdin?: string;
  /** progetti su disco: contenuto dell'ultimo salvataggio su disco */
  saved?: Record<string, string>;
}

const META_KEY = 'codium:projects';
let metas: ProjectMeta[] = readMetas();
const listeners = new Set<() => void>();

function readMetas(): ProjectMeta[] {
  try {
    return JSON.parse(localStorage.getItem(META_KEY) ?? '[]');
  } catch {
    return [];
  }
}
function writeMetas(next: ProjectMeta[]) {
  metas = next;
  try {
    localStorage.setItem(META_KEY, JSON.stringify(next));
  } catch {
    /* storage pieno */
  }
  listeners.forEach((l) => l());
}
window.addEventListener('storage', (e) => {
  if (e.key === META_KEY) {
    metas = readMetas();
    listeners.forEach((l) => l());
  }
});

export function useProjects(): ProjectMeta[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => metas,
  );
}

export const getMeta = (id: string) => metas.find((m) => m.id === id);
export const now = () => new Date().toISOString();
export const uid = () => crypto.randomUUID();

export function updateMeta(id: string, patch: Partial<ProjectMeta>) {
  writeMetas(metas.map((m) => (m.id === id ? { ...m, ...patch } : m)));
}

export async function createProject(opts: {
  name: string; language: string; files?: TemplateFile[]; entry?: string | null; kind?: ProjectKind; id?: string; live?: boolean; dirs?: string[]; lesson?: LessonLink;
}): Promise<string> {
  const id = opts.id ?? uid();
  const files = opts.files ?? starterFor(opts.language);
  const entry = opts.entry !== undefined ? opts.entry : files.find((f) => f.path === getLanguage(opts.language).mainFile)?.path ?? files[0]?.path ?? null;
  const data: ProjectData = { files, dirs: opts.dirs ?? [], entry, openTabs: entry ? [entry] : [], active: entry };
  await idbSet(`proj:${id}`, data);
  const meta: ProjectMeta = { id, name: opts.name, language: opts.language, kind: opts.kind ?? 'browser', createdAt: now(), updatedAt: now(), live: opts.live, lesson: opts.lesson };
  writeMetas([meta, ...metas.filter((m) => m.id !== id)]);
  return id;
}

export const loadProject = (id: string) => idbGet<ProjectData>(`proj:${id}`);

export async function saveProject(id: string, data: ProjectData) {
  await idbSet(`proj:${id}`, data);
  updateMeta(id, { updatedAt: now() });
}

export async function deleteProject(id: string) {
  await idbDel(`proj:${id}`);
  await idbDel(`handle:${id}`);
  writeMetas(metas.filter((m) => m.id !== id));
}

export async function duplicateProject(id: string): Promise<string | null> {
  const meta = getMeta(id);
  const data = await loadProject(id);
  if (!meta || !data) return null;
  return createProject({ name: `${meta.name} (copia)`, language: meta.language, files: data.files, entry: data.entry, dirs: data.dirs });
}
