/// <reference lib="webworker" />
// Esegue JavaScript (o TypeScript già transpilato) in un Web Worker isolato.
// Output in streaming, input() interattivo e console REPL persistente.
import type { WorkerIn, WorkerOut } from './protocol';

const post = (m: WorkerOut) => self.postMessage(m);

const fmt = (v: unknown, depth = 0): string => {
  if (typeof v === 'string') return depth ? JSON.stringify(v) : v;
  if (v instanceof Error) return `${v.name}: ${v.message}`;
  if (typeof v === 'function') return `[Function ${v.name || 'anonima'}]`;
  if (typeof v === 'undefined') return 'undefined';
  if (typeof v === 'bigint') return `${v}n`;
  if (typeof v === 'symbol') return v.toString();
  if (v instanceof Map) return `Map(${v.size}) ${fmt(Object.fromEntries(v), depth + 1)}`;
  if (v instanceof Set) return `Set(${v.size}) ${fmt([...v], depth + 1)}`;
  try {
    return typeof v === 'object' && v !== null ? JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? `${x}n` : x), 2) : String(v);
  } catch {
    return String(v);
  }
};

let stdinLines: string[] = [];
let interactive = true;
let pendingInput: ((s: string | null) => void) | null = null;
const counters = new Map<string, number>();
const timers = new Map<string, number>();
const line = (a: unknown[]) => a.map((x) => fmt(x)).join(' ') + '\n';

const fakeConsole = {
  log: (...a: unknown[]) => post({ t: 'out', s: line(a) }),
  info: (...a: unknown[]) => post({ t: 'out', s: line(a) }),
  debug: (...a: unknown[]) => post({ t: 'out', s: line(a) }),
  warn: (...a: unknown[]) => post({ t: 'err', s: line(a) }),
  error: (...a: unknown[]) => post({ t: 'err', s: line(a) }),
  table: (data: unknown) => {
    if (data && typeof data === 'object') {
      const entries = Object.entries(data as Record<string, unknown>);
      const cols = new Set<string>();
      entries.forEach(([, v]) => (v && typeof v === 'object' ? Object.keys(v).forEach((k) => cols.add(k)) : cols.add('valore')));
      const columns = ['(indice)', ...cols];
      const rows = entries.map(([k, v]) => [k, ...[...cols].map((c) => (v && typeof v === 'object' ? fmt((v as Record<string, unknown>)[c], 1) : c === 'valore' ? fmt(v, 1) : ''))]);
      post({ t: 'table', columns, rows });
    } else post({ t: 'out', s: line([data]) });
  },
  clear: () => post({ t: 'sys', s: '\u001bclear' }),
  count: (l = 'default') => { const n = (counters.get(l) ?? 0) + 1; counters.set(l, n); post({ t: 'out', s: `${l}: ${n}\n` }); },
  time: (l = 'default') => { timers.set(l, performance.now()); },
  timeEnd: (l = 'default') => { const s = timers.get(l); if (s !== undefined) post({ t: 'out', s: `${l}: ${(performance.now() - s).toFixed(2)} ms\n` }); },
  assert: (c: unknown, ...a: unknown[]) => { if (!c) post({ t: 'err', s: 'Assertion failed: ' + line(a) }); },
  group: (...a: unknown[]) => a.length && post({ t: 'out', s: line(a) }),
  groupEnd: () => {},
};

function readLine(): string | null {
  return stdinLines.length ? stdinLines.shift()! : null;
}

function input(prompt = ''): Promise<string> {
  const preset = readLine();
  if (preset !== null) {
    post({ t: 'out', s: prompt + preset + '\n' });
    return Promise.resolve(preset);
  }
  if (!interactive) {
    if (prompt) post({ t: 'out', s: prompt });
    return Promise.resolve('');
  }
  post({ t: 'input', prompt: String(prompt) });
  return new Promise((res) => { pendingInput = (s) => res(s ?? ''); });
}

Object.assign(self, { input, readLine, prompt: input });
// Le funzioni del worker non devono essere raggiungibili dal codice utente
const realConsole = self.console;
Object.defineProperty(self, 'console', { value: fakeConsole, configurable: true });

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

function errText(ex: unknown) {
  const x = ex as Error;
  if (x && typeof x === 'object' && 'message' in x) {
    // riga dell'errore nel codice utente (offset di 2 per l'intestazione)
    const m = /<anonymous>:(\d+):(\d+)/.exec(x.stack ?? '');
    const where = m ? ` (riga ${Number(m[1]) - 2})` : '';
    return `${x.name ?? 'Error'}: ${x.message}${where}\n`;
  }
  return `Uncaught ${fmt(ex)}\n`;
}

self.addEventListener('unhandledrejection', (e) => { post({ t: 'err', s: errText(e.reason) }); });
self.addEventListener('error', (e) => { post({ t: 'err', s: `${e.message}\n` }); });

self.onmessage = async (e: MessageEvent<WorkerIn>) => {
  const m = e.data;
  if (m.t === 'input') {
    const p = pendingInput;
    pendingInput = null;
    p?.(m.s);
    return;
  }
  if (m.t === 'repl') {
    try {
      let v: unknown;
      try {
        v = (0, eval)(m.code);
      } catch (ex) {
        // supporto a await nella console
        if (ex instanceof SyntaxError && /await/.test(m.code)) v = await new AsyncFunction(`return (${m.code})`)();
        else throw ex;
      }
      if (v instanceof Promise) v = await v;
      post({ t: 'repl', id: m.id, ok: true, s: fmt(v, 1) });
    } catch (ex) {
      post({ t: 'repl', id: m.id, ok: false, s: errText(ex).trimEnd() });
    }
    return;
  }
  if (m.t !== 'run') return;
  stdinLines = m.stdin ? m.stdin.replace(/\r\n/g, '\n').split('\n') : [];
  if (stdinLines.length && stdinLines[stdinLines.length - 1] === '') stdinLines.pop();
  interactive = m.interactive;
  const src = m.files.find((f) => f.path === m.entry)?.content ?? '';
  const start = performance.now();
  let code = 0;
  try {
    const fn = new AsyncFunction(`"use strict";\n${src}`);
    await fn();
  } catch (ex) {
    code = 1;
    post({ t: 'err', s: errText(ex) });
  }
  post({ t: 'done', code, ms: Math.round(performance.now() - start) });
  void realConsole;
};
post({ t: 'ready' });
