import { transform } from 'sucrase';
import { getLanguage, languageFromPath, runKindFor, type RunKind } from '../languages';
import type { RunFile, WorkerIn, WorkerOut } from './protocol';

export type { RunFile } from './protocol';

export interface RunEvents {
  onOut: (s: string) => void;
  onErr: (s: string) => void;
  onSys: (s: string) => void;
  onTable: (columns: string[], rows: unknown[][]) => void;
  onInput: (prompt: string) => void;
  onClear: () => void;
}

export interface RunOptions {
  files: RunFile[];
  entry: string;
  stdin: string;
  interactive: boolean;
}

export interface RunHandle {
  kind: RunKind;
  done: Promise<{ code: number; ms: number }>;
  stop: () => void;
  sendInput: (s: string | null) => void;
}

const PISTON_URL = (import.meta.env.VITE_PISTON_URL as string | undefined)?.replace(/\/$/, '') ?? '';
export const remoteConfigured = Boolean(PISTON_URL);
export const runtimeUrl = (p: string) => new URL(`runtimes/${p}`, document.baseURI).href;
/** JSPI: necessario per input() interattivo in Python */
export const pythonInteractive = typeof (WebAssembly as unknown as { Suspending?: unknown }).Suspending === 'function';

const factories: Partial<Record<RunKind, () => Worker>> = {
  python: () => new Worker(new URL('./python.worker.ts', import.meta.url), { type: 'module' }),
  javascript: () => new Worker(new URL('./js.worker.ts', import.meta.url), { type: 'module' }),
  typescript: () => new Worker(new URL('./js.worker.ts', import.meta.url), { type: 'module' }),
  sql: () => new Worker(new URL('./sql.worker.ts', import.meta.url), { type: 'module' }),
};

/** Worker persistenti per linguaggio: il programma in corso e la console condividono lo stato. */
const workers: Partial<Record<'python' | 'js' | 'sql', Worker>> = {};
const slotFor = (k: RunKind) => (k === 'python' ? 'python' : k === 'sql' ? 'sql' : 'js');

function getWorker(kind: RunKind, fresh: boolean): Worker {
  const slot = slotFor(kind);
  if (fresh && slot !== 'python') {
    // JS e SQL ripartono da zero ad ogni esecuzione
    workers[slot]?.terminate();
    delete workers[slot];
  }
  return (workers[slot] ??= factories[kind]!());
}

function killWorker(kind: RunKind) {
  const slot = slotFor(kind);
  workers[slot]?.terminate();
  delete workers[slot];
}

export function preloadPython() {
  const w = getWorker('python', false);
  w.postMessage({ t: 'repl', id: -1, code: 'None', baseUrl: runtimeUrl('pyodide/') } satisfies WorkerIn);
}

function transpileTs(src: string): string {
  return transform(src, { transforms: ['typescript'], disableESTransforms: true }).code;
}

export function startRun(opts: RunOptions, ev: RunEvents): RunHandle {
  const kind = runKindFor(opts.entry);
  if (kind === 'python' || kind === 'javascript' || kind === 'typescript' || kind === 'sql') return runInWorker(kind, opts, ev);
  return runRemote(kind, opts, ev);
}

function runInWorker(kind: RunKind, opts: RunOptions, ev: RunEvents): RunHandle {
  let files = opts.files;
  if (kind === 'typescript') {
    try {
      files = files.map((f) => (f.path === opts.entry ? { ...f, content: transpileTs(f.content) } : f));
    } catch (ex) {
      ev.onErr(`Errore di sintassi TypeScript: ${(ex as Error).message}\n`);
      return { kind, done: Promise.resolve({ code: 1, ms: 0 }), stop: () => {}, sendInput: () => {} };
    }
  }
  const w = getWorker(kind, true);
  let finish!: (r: { code: number; ms: number }) => void;
  const done = new Promise<{ code: number; ms: number }>((r) => (finish = r));
  let ended = false;
  const end = (r: { code: number; ms: number }) => {
    if (ended) return;
    ended = true;
    w.removeEventListener('message', onMsg);
    w.removeEventListener('error', onError);
    finish(r);
  };
  const onMsg = (e: MessageEvent<WorkerOut>) => {
    const m = e.data;
    switch (m.t) {
      case 'out': ev.onOut(m.s); break;
      case 'err': ev.onErr(m.s); break;
      case 'sys': if (m.s === '\u001bclear') ev.onClear(); else ev.onSys(m.s); break;
      case 'table': ev.onTable(m.columns, m.rows); break;
      case 'input': ev.onInput(m.prompt); break;
      case 'done': end({ code: m.code, ms: m.ms }); break;
    }
  };
  const onError = (e: ErrorEvent) => {
    ev.onErr(`${e.message || 'Errore del worker'}\n`);
    end({ code: 1, ms: 0 });
  };
  w.addEventListener('message', onMsg);
  w.addEventListener('error', onError);
  w.postMessage({
    t: 'run', files, entry: opts.entry, stdin: opts.stdin, interactive: opts.interactive,
    baseUrl: runtimeUrl('pyodide/'), wasmUrl: runtimeUrl('sql-wasm.wasm'),
  } satisfies WorkerIn);
  const start = performance.now();
  return {
    kind,
    done,
    stop: () => {
      if (ended) return;
      killWorker(kind);
      ev.onSys('\nEsecuzione interrotta.\n');
      end({ code: 130, ms: Math.round(performance.now() - start) });
    },
    sendInput: (s) => w.postMessage({ t: 'input', s } satisfies WorkerIn),
  };
}

function runRemote(kind: RunKind, opts: RunOptions, ev: RunEvents): RunHandle {
  const l = languageFromPath(opts.entry) ?? getLanguage('python');
  const ctrl = new AbortController();
  const start = performance.now();
  const done = (async () => {
    if (kind !== 'remote' || !l.piston) {
      ev.onErr(`Non so come eseguire "${opts.entry}".\n`);
      return { code: 1, ms: 0 };
    }
    if (!PISTON_URL) {
      ev.onErr(
        `${l.label} è un linguaggio compilato: per eseguirlo serve un server di esecuzione (Piston).\n` +
          'Avvialo con "docker compose up -d" e imposta VITE_PISTON_URL nel file .env (vedi README).\n' +
          'Nel frattempo puoi scrivere il codice con evidenziazione e suggerimenti.\n',
      );
      return { code: 1, ms: 0 };
    }
    ev.onSys(`Compilazione ed esecuzione di ${l.label} sul server…\n`);
    try {
      // il file principale va per primo
      const files = [...opts.files].sort((a, b) => (a.path === opts.entry ? -1 : b.path === opts.entry ? 1 : 0)).map((f) => ({ name: f.path, content: f.content }));
      const res = await fetch(`${PISTON_URL}/execute`, {
        method: 'POST', signal: ctrl.signal, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language: l.piston, version: '*', files, stdin: opts.stdin, run_timeout: 10000, compile_timeout: 15000 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message ?? `HTTP ${res.status}`);
      const c = data.compile;
      if (c && c.code !== 0) {
        if (c.stdout) ev.onOut(c.stdout);
        ev.onErr(c.stderr || c.output || 'Errore di compilazione\n');
        return { code: c.code ?? 1, ms: Math.round(performance.now() - start) };
      }
      const r = data.run ?? {};
      if (r.stdout) ev.onOut(r.stdout);
      if (r.stderr) ev.onErr(r.stderr);
      if (r.signal === 'SIGKILL') ev.onErr('Processo terminato (tempo o memoria esauriti).\n');
      return { code: r.code ?? 0, ms: Math.round(performance.now() - start) };
    } catch (ex) {
      if ((ex as Error).name === 'AbortError') return { code: 130, ms: 0 };
      ev.onErr(`Server di esecuzione non raggiungibile: ${(ex as Error).message}\n`);
      return { code: 1, ms: 0 };
    }
  })();
  return { kind, done, stop: () => { ctrl.abort(); ev.onSys('\nEsecuzione interrotta.\n'); }, sendInput: () => {} };
}

/** Console REPL: valuta un'espressione nel worker del linguaggio. */
let replId = 0;
export type ReplLang = 'python' | 'javascript' | 'sql';
export function evalRepl(lang: ReplLang, code: string, ev: Pick<RunEvents, 'onOut' | 'onErr' | 'onSys' | 'onTable'>): Promise<{ ok: boolean; s: string }> {
  const kind: RunKind = lang;
  const w = getWorker(kind, false);
  const id = ++replId;
  return new Promise((resolve) => {
    const onMsg = (e: MessageEvent<WorkerOut>) => {
      const m = e.data;
      if (m.t === 'out') ev.onOut(m.s);
      else if (m.t === 'err') ev.onErr(m.s);
      else if (m.t === 'sys') ev.onSys(m.s);
      else if (m.t === 'table') ev.onTable(m.columns, m.rows);
      else if (m.t === 'repl' && m.id === id) {
        w.removeEventListener('message', onMsg);
        resolve({ ok: m.ok, s: m.s });
      }
    };
    w.addEventListener('message', onMsg);
    w.postMessage({ t: 'repl', id, code, baseUrl: lang === 'sql' ? runtimeUrl('sql-wasm.wasm') : runtimeUrl('pyodide/') } satisfies WorkerIn);
  });
}
