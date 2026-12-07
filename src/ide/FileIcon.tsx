import { File, FileCode2, FileJson, FileText, FileImage, Folder, FolderOpen, Database, Globe, Palette, Settings2, Terminal } from 'lucide-react';
import { extOf, fileColor } from '../lib/languages';

export function FileIcon({ path, className = 'size-4' }: { path: string; className?: string }) {
  const ext = extOf(path);
  const color = fileColor(path);
  const name = path.split('/').pop()!.toLowerCase();
  const props = { className: `${className} shrink-0`, style: { color } };
  if (name === 'readme.md') return <FileText {...props} style={{ color: '#60a5fa' }} />;
  if (['html', 'htm'].includes(ext)) return <Globe {...props} />;
  if (['css', 'scss', 'less'].includes(ext)) return <Palette {...props} />;
  if (['json'].includes(ext)) return <FileJson {...props} />;
  if (['md', 'txt', 'markdown'].includes(ext)) return <FileText {...props} />;
  if (['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp'].includes(ext)) return <FileImage {...props} />;
  if (['sql', 'db'].includes(ext)) return <Database {...props} />;
  if (['sh', 'bat', 'ps1'].includes(ext)) return <Terminal {...props} />;
  if (['yml', 'yaml', 'toml', 'ini', 'env'].includes(ext) || name.startsWith('.')) return <Settings2 {...props} />;
  if (ext) return <FileCode2 {...props} />;
  return <File {...props} />;
}

export function FolderIcon({ open, className = 'size-4' }: { open?: boolean; className?: string }) {
  return open ? <FolderOpen className={`${className} shrink-0 text-amber-400/90`} /> : <Folder className={`${className} shrink-0 text-amber-400/90`} />;
}
