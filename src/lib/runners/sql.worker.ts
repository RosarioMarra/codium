/// <reference lib="webworker" />
// Esegue SQL (SQLite) nel browser con sql.js; i risultati diventano tabelle.
import initSqlJs, { type Database } from 'sql.js';
import type { WorkerIn, WorkerOut } from './protocol';

const post = (m: WorkerOut) => self.postMessage(m);
let db: Database | null = null;
let SQLp: ReturnType<typeof initSqlJs> | null = null;

async function exec(sql: string, wasmUrl: string) {
  SQLp ??= initSqlJs({ locateFile: () => wasmUrl });
  const SQL = await SQLp;
  db ??= new SQL.Database();
  const res = db.exec(sql);
  for (const r of res) post({ t: 'table', columns: r.columns, rows: r.values });
  return res.length;
}

let wasm = '';
self.onmessage = async (e: MessageEvent<WorkerIn>) => {
  const m = e.data;
  if (m.t === 'run') {
    wasm = m.wasmUrl!;
    const start = performance.now();
    db?.close();
    db = null;
    let code = 0;
    try {
      const main = m.files.find((f) => f.path === m.entry)?.content ?? '';
      const n = await exec(main, wasm);
      const changes = db!.getRowsModified();
      if (!n) post({ t: 'sys', s: `Eseguito. Righe modificate dall'ultima istruzione: ${changes}\n` });
    } catch (ex) {
      code = 1;
      post({ t: 'err', s: `Errore SQL: ${(ex as Error).message}\n` });
    }
    post({ t: 'done', code, ms: Math.round(performance.now() - start) });
  } else if (m.t === 'repl') {
    try {
      const n = await exec(m.code, wasm || m.baseUrl!);
      post({ t: 'repl', id: m.id, ok: true, s: n ? '' : 'OK' });
    } catch (ex) {
      post({ t: 'repl', id: m.id, ok: false, s: `Errore SQL: ${(ex as Error).message}` });
    }
  }
};
post({ t: 'ready' });
