// Accesso a cartelle del computer (File System Access API, Chrome/Edge).
import { idbGet, idbSet } from './db';
import { IGNORED_DIRS, isProbablyText } from './share';
import type { TemplateFile } from './templates';

type Perm = 'granted' | 'denied' | 'prompt';
interface PermHandle { queryPermission(o: { mode: string }): Promise<Perm>; requestPermission(o: { mode: string }): Promise<Perm> }

export const canOpenFolder = typeof window !== 'undefined' && 'showDirectoryPicker' in window;

export async function pickFolder(): Promise<FileSystemDirectoryHandle> {
  return (window as unknown as { showDirectoryPicker(o: object): Promise<FileSystemDirectoryHandle> }).showDirectoryPicker({ mode: 'readwrite' });
}

export async function readFolder(dir: FileSystemDirectoryHandle): Promise<{ files: TemplateFile[]; dirs: string[]; skipped: number }> {
  const files: TemplateFile[] = [];
  const dirs: string[] = [];
  let skipped = 0;
  const walk = async (h: FileSystemDirectoryHandle, prefix: string) => {
    let hasChildren = false;
    for await (const [name, entry] of (h as unknown as { entries(): AsyncIterable<[string, FileSystemHandle]> }).entries()) {
      hasChildren = true;
      const path = prefix + name;
      if (entry.kind === 'directory') {
        if (IGNORED_DIRS.has(name)) continue;
        await walk(entry as FileSystemDirectoryHandle, path + '/');
      } else {
        const file = await (entry as FileSystemFileHandle).getFile();
        if (!isProbablyText(path) || file.size > 2_000_000 || files.length > 2000) { skipped++; continue; }
        files.push({ path, content: await file.text() });
      }
    }
    if (!hasChildren && prefix) dirs.push(prefix.slice(0, -1));
  };
  await walk(dir, '');
  return { files, dirs, skipped };
}

export const saveHandle = (projectId: string, h: FileSystemDirectoryHandle) => idbSet(`handle:${projectId}`, h);
export const loadHandle = (projectId: string) => idbGet<FileSystemDirectoryHandle>(`handle:${projectId}`);

export async function hasPermission(h: FileSystemDirectoryHandle, request = false): Promise<boolean> {
  const ph = h as unknown as PermHandle;
  if ((await ph.queryPermission({ mode: 'readwrite' })) === 'granted') return true;
  if (!request) return false;
  return (await ph.requestPermission({ mode: 'readwrite' })) === 'granted';
}

async function dirFor(root: FileSystemDirectoryHandle, path: string, create: boolean) {
  const parts = path.split('/');
  parts.pop();
  let d = root;
  for (const p of parts) d = await d.getDirectoryHandle(p, { create });
  return d;
}

export async function writeFile(root: FileSystemDirectoryHandle, path: string, content: string) {
  const d = await dirFor(root, path, true);
  const fh = await d.getFileHandle(path.split('/').pop()!, { create: true });
  const w = await fh.createWritable();
  await w.write(content);
  await w.close();
}

export async function makeDir(root: FileSystemDirectoryHandle, path: string) {
  await dirFor(root, path + '/x', true);
}

export async function removePath(root: FileSystemDirectoryHandle, path: string) {
  try {
    const d = await dirFor(root, path, false);
    await d.removeEntry(path.split('/').pop()!, { recursive: true });
  } catch {
    /* già rimosso */
  }
}
