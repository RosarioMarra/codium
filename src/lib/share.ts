import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import type { TemplateFile } from './templates';

export interface SharedProject { name: string; language: string; entry: string | null; files: TemplateFile[] }

const b64url = (u: Uint8Array) => {
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function pipe(data: Uint8Array, stream: CompressionStream | DecompressionStream) {
  const out = new Response(new Blob([data as BlobPart]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}

/** Codifica un progetto in un link (compresso, nessun server). */
export async function encodeShare(p: SharedProject): Promise<string> {
  const json = JSON.stringify({ n: p.name, l: p.language, e: p.entry, f: p.files.map((f) => [f.path, f.content]) });
  const z = await pipe(new TextEncoder().encode(json), new CompressionStream('deflate-raw'));
  return b64url(z);
}

export async function decodeShare(s: string): Promise<SharedProject> {
  const raw = await pipe(fromB64url(s), new DecompressionStream('deflate-raw'));
  const j = JSON.parse(new TextDecoder().decode(raw));
  return { name: String(j.n ?? 'Progetto condiviso'), language: String(j.l ?? 'python'), entry: j.e ?? null, files: (j.f as [string, string][]).map(([path, content]) => ({ path, content })) };
}

export function shareUrl(code: string) {
  return `${location.origin}${location.pathname}#/s/${code}`;
}

export function zipFiles(files: TemplateFile[], root = ''): Uint8Array {
  const entries: Record<string, Uint8Array> = {};
  for (const f of files) entries[(root ? root + '/' : '') + f.path] = strToU8(f.content);
  return zipSync(entries, { level: 6 });
}

const BINARY_EXT = /\.(png|jpe?g|gif|webp|ico|bmp|pdf|zip|gz|tar|7z|rar|exe|dll|so|dylib|class|jar|wasm|mp3|mp4|mov|avi|ogg|wav|woff2?|ttf|otf|eot|pyc|o|a|bin|db|sqlite)$/i;
export const isProbablyText = (path: string) => !BINARY_EXT.test(path);
export const IGNORED_DIRS = new Set(['node_modules', '.git', '__pycache__', '.venv', 'venv', 'dist', 'build', '.next', '.idea', '.vscode', 'target', '.DS_Store']);
const ignored = (path: string) => path.split('/').some((seg) => IGNORED_DIRS.has(seg));

export function unzipFiles(data: Uint8Array): TemplateFile[] {
  const out: TemplateFile[] = [];
  const all = unzipSync(data);
  for (const [path, bytes] of Object.entries(all)) {
    if (path.endsWith('/') || !isProbablyText(path) || ignored(path) || bytes.length > 2_000_000) continue;
    out.push({ path, content: strFromU8(bytes) });
  }
  return stripCommonRoot(out);
}

/** Se tutti i file stanno in un'unica cartella, la rimuove. */
export function stripCommonRoot(files: TemplateFile[]): TemplateFile[] {
  if (!files.length) return files;
  const first = files[0].path.split('/')[0];
  if (files.every((f) => f.path.includes('/') && f.path.split('/')[0] === first)) {
    return files.map((f) => ({ ...f, path: f.path.slice(first.length + 1) }));
  }
  return files;
}

export function download(name: string, data: BlobPart, type = 'application/octet-stream') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** Legge file caricati (input o trascinamento), anche intere cartelle. */
export async function readDropped(items: DataTransferItemList | null, files: FileList | null): Promise<TemplateFile[]> {
  const out: TemplateFile[] = [];
  const readFile = async (file: File, path: string) => {
    if (ignored(path) || file.size > 2_000_000) return;
    if (/\.zip$/i.test(path)) {
      out.push(...unzipFiles(new Uint8Array(await file.arrayBuffer())));
      return;
    }
    if (isProbablyText(path)) out.push({ path, content: await file.text() });
  };
  const entries = items ? [...items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean) as FileSystemEntry[] : [];
  if (entries.length) {
    const walk = async (entry: FileSystemEntry, prefix: string): Promise<void> => {
      if (entry.isFile) {
        const f = await new Promise<File>((res, rej) => (entry as FileSystemFileEntry).file(res, rej));
        await readFile(f, prefix + entry.name);
      } else if (entry.isDirectory) {
        if (IGNORED_DIRS.has(entry.name)) return;
        const reader = (entry as FileSystemDirectoryEntry).createReader();
        let batch: FileSystemEntry[];
        do {
          batch = await new Promise<FileSystemEntry[]>((res, rej) => reader.readEntries(res, rej));
          for (const e of batch) await walk(e, prefix + entry.name + '/');
        } while (batch.length);
      }
    };
    for (const e of entries) await walk(e, '');
    return out;
  }
  for (const f of files ? [...files] : []) await readFile(f, (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name);
  return stripCommonRoot(out);
}
