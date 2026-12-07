// Copia i runtime WebAssembly (Python, SQLite) in public/runtimes,
// così l'app funziona senza scaricare nulla da CDN esterni.
import { cpSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'public', 'runtimes');
mkdirSync(join(out, 'pyodide'), { recursive: true });
for (const f of ['pyodide.mjs', 'pyodide.asm.js', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json']) {
  cpSync(join(root, 'node_modules', 'pyodide', f), join(out, 'pyodide', f));
}
cpSync(join(root, 'node_modules', 'sql.js', 'dist', 'sql-wasm-browser.wasm'), join(out, 'sql-wasm.wasm'));
console.log('Runtime copiati in public/runtimes');
