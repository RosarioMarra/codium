/** Come viene eseguito un file. */
export type RunKind = 'python' | 'javascript' | 'typescript' | 'sql' | 'web' | 'markdown' | 'remote' | 'none';

export interface Language {
  id: string;
  label: string;
  monaco: string;
  ext: string;
  mainFile: string;
  run: RunKind;
  /** nome del runtime per un server Piston (linguaggi compilati) */
  piston?: string;
  color: string;
  short: string;
  description: string;
}

export const LANGUAGES: Language[] = [
  { id: 'python', label: 'Python', monaco: 'python', ext: 'py', mainFile: 'main.py', run: 'python', piston: 'python', color: '#3b82f6', short: 'Py', description: 'Pyodide nel browser, input() interattivo' },
  { id: 'javascript', label: 'JavaScript', monaco: 'javascript', ext: 'js', mainFile: 'main.js', run: 'javascript', piston: 'javascript', color: '#eab308', short: 'JS', description: 'Eseguito in un worker isolato' },
  { id: 'typescript', label: 'TypeScript', monaco: 'typescript', ext: 'ts', mainFile: 'main.ts', run: 'typescript', piston: 'typescript', color: '#2563eb', short: 'TS', description: 'Controllo dei tipi nell’editor' },
  { id: 'web', label: 'HTML/CSS/JS', monaco: 'html', ext: 'html', mainFile: 'index.html', run: 'web', color: '#f97316', short: '</>', description: 'Sito web con anteprima live' },
  { id: 'sql', label: 'SQL', monaco: 'sql', ext: 'sql', mainFile: 'main.sql', run: 'sql', piston: 'sqlite3', color: '#14b8a6', short: 'SQL', description: 'SQLite nel browser, risultati in tabella' },
  { id: 'markdown', label: 'Markdown', monaco: 'markdown', ext: 'md', mainFile: 'README.md', run: 'markdown', color: '#a1a1aa', short: 'MD', description: 'Documenti con anteprima' },
  { id: 'java', label: 'Java', monaco: 'java', ext: 'java', mainFile: 'Main.java', run: 'remote', piston: 'java', color: '#ef4444', short: 'Jv', description: 'Richiede un server di esecuzione' },
  { id: 'c', label: 'C', monaco: 'c', ext: 'c', mainFile: 'main.c', run: 'remote', piston: 'c', color: '#64748b', short: 'C', description: 'Richiede un server di esecuzione' },
  { id: 'cpp', label: 'C++', monaco: 'cpp', ext: 'cpp', mainFile: 'main.cpp', run: 'remote', piston: 'c++', color: '#6366f1', short: 'C++', description: 'Richiede un server di esecuzione' },
  { id: 'csharp', label: 'C#', monaco: 'csharp', ext: 'cs', mainFile: 'Program.cs', run: 'remote', piston: 'csharp', color: '#8b5cf6', short: 'C#', description: 'Richiede un server di esecuzione' },
  { id: 'go', label: 'Go', monaco: 'go', ext: 'go', mainFile: 'main.go', run: 'remote', piston: 'go', color: '#06b6d4', short: 'Go', description: 'Richiede un server di esecuzione' },
  { id: 'rust', label: 'Rust', monaco: 'rust', ext: 'rs', mainFile: 'main.rs', run: 'remote', piston: 'rust', color: '#ea580c', short: 'Rs', description: 'Richiede un server di esecuzione' },
  { id: 'php', label: 'PHP', monaco: 'php', ext: 'php', mainFile: 'main.php', run: 'remote', piston: 'php', color: '#818cf8', short: 'PHP', description: 'Richiede un server di esecuzione' },
  { id: 'ruby', label: 'Ruby', monaco: 'ruby', ext: 'rb', mainFile: 'main.rb', run: 'remote', piston: 'ruby', color: '#dc2626', short: 'Rb', description: 'Richiede un server di esecuzione' },
  { id: 'kotlin', label: 'Kotlin', monaco: 'kotlin', ext: 'kt', mainFile: 'main.kt', run: 'remote', piston: 'kotlin', color: '#a855f7', short: 'Kt', description: 'Richiede un server di esecuzione' },
  { id: 'swift', label: 'Swift', monaco: 'swift', ext: 'swift', mainFile: 'main.swift', run: 'remote', piston: 'swift', color: '#f97316', short: 'Sw', description: 'Richiede un server di esecuzione' },
  { id: 'bash', label: 'Bash', monaco: 'shell', ext: 'sh', mainFile: 'main.sh', run: 'remote', piston: 'bash', color: '#22c55e', short: 'sh', description: 'Richiede un server di esecuzione' },
];

export const LANG_BY_ID: Record<string, Language> = Object.fromEntries(LANGUAGES.map((l) => [l.id, l]));

export function getLanguage(id: string): Language {
  return LANG_BY_ID[id] ?? LANGUAGES[0];
}

/** Estensioni aggiuntive riconosciute dall'editor (solo evidenziazione). */
const EXTRA_MONACO: Record<string, string> = {
  htm: 'html', css: 'css', scss: 'scss', less: 'less', json: 'json', jsx: 'javascript', mjs: 'javascript', cjs: 'javascript',
  tsx: 'typescript', mts: 'typescript', xml: 'xml', svg: 'xml', yml: 'yaml', yaml: 'yaml', txt: 'plaintext', ini: 'ini',
  toml: 'ini', h: 'c', hpp: 'cpp', cc: 'cpp', markdown: 'markdown', dockerfile: 'dockerfile', bat: 'bat', ps1: 'powershell',
  r: 'r', lua: 'lua', pl: 'perl', scala: 'scala', dart: 'dart', vue: 'html', svelte: 'html', graphql: 'graphql', csv: 'plaintext',
};

export const extOf = (path: string) => {
  const name = path.split('/').pop() ?? '';
  if (name.toLowerCase() === 'dockerfile') return 'dockerfile';
  const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(i + 1).toLowerCase() : '';
};

export function languageFromPath(path: string): Language | undefined {
  const ext = extOf(path);
  if (ext === 'htm') return LANG_BY_ID.web;
  return LANGUAGES.find((l) => l.ext === ext);
}

export function monacoLanguageFor(path: string): string {
  const ext = extOf(path);
  return languageFromPath(path)?.monaco ?? EXTRA_MONACO[ext] ?? 'plaintext';
}

/** Come eseguire un file in base all'estensione. */
export function runKindFor(path: string): RunKind {
  const l = languageFromPath(path);
  if (l) return l.run;
  const ext = extOf(path);
  if (ext === 'mjs' || ext === 'cjs' || ext === 'jsx') return 'javascript';
  if (ext === 'tsx' || ext === 'mts') return 'typescript';
  return 'none';
}

export const isRunnable = (path: string) => runKindFor(path) !== 'none';

/** Colore dell'icona del file nell'esplora risorse. */
export function fileColor(path: string): string {
  const l = languageFromPath(path);
  if (l) return l.color;
  const ext = extOf(path);
  return ({ css: '#38bdf8', scss: '#ec4899', json: '#facc15', svg: '#f59e0b', yml: '#f87171', yaml: '#f87171', txt: '#a1a1aa' } as Record<string, string>)[ext] ?? '#a1a1aa';
}
