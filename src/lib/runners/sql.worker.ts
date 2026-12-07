/// <reference lib="webworker" />
// Esegue SQL (SQLite) nel browser con sql.js. Output nel formato della CLI sqlite3: colonne separate da "|".
import initSqlJs from 'sql.js';

self.onmessage = async (e: MessageEvent<{ code: string; wasmUrl: string }>) => {
  const { code, wasmUrl } = e.data;
  const start = performance.now();
  try {
    const SQL = await initSqlJs({ locateFile: () => wasmUrl });
    const db = new SQL.Database();
    let stdout = '';
    let stderr = '';
    let exitCode = 0;
    try {
      for (const res of db.exec(code)) {
        for (const row of res.values) stdout += row.map((v) => (v === null ? '' : String(v))).join('|') + '\n';
      }
    } catch (ex) {
      exitCode = 1;
      stderr = `Errore SQL: ${(ex as Error).message}\n`;
    }
    db.close();
    self.postMessage({ stdout, stderr, exitCode, timeMs: Math.round(performance.now() - start) });
  } catch (ex) {
    self.postMessage({ stdout: '', stderr: `Impossibile avviare SQLite: ${(ex as Error).message}\n`, exitCode: 1, timeMs: 0 });
  }
};
