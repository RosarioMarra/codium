/// <reference lib="webworker" />
// Esegue JavaScript (o TypeScript già transpilato) in un Web Worker isolato.
// Espone `input()` (asincrono) e `readLine()` che leggono riga per riga lo stdin fornito.

interface RunMsg { code: string; stdin: string }

const fmt = (v: unknown): string => {
  if (typeof v === 'string') return v;
  try {
    return typeof v === 'object' ? JSON.stringify(v, null, 2) : String(v);
  } catch {
    return String(v);
  }
};

self.onmessage = async (e: MessageEvent<RunMsg>) => {
  const { code, stdin } = e.data;
  const lines = stdin.length ? stdin.replace(/\r\n/g, '\n').split('\n') : [];
  let stdout = '';
  let stderr = '';
  const out = (...a: unknown[]) => { stdout += a.map(fmt).join(' ') + '\n'; };
  const err = (...a: unknown[]) => { stderr += a.map(fmt).join(' ') + '\n'; };
  const fakeConsole = { log: out, info: out, debug: out, table: out, warn: err, error: err };
  const readLine = () => (lines.length ? lines.shift()! : null);
  const input = async (prompt?: string) => { if (prompt) stdout += prompt; return readLine() ?? ''; };

  const start = performance.now();
  let exitCode = 0;
  try {
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
    const fn = new AsyncFunction('console', 'input', 'readLine', 'prompt', `"use strict";\n${code}`);
    await fn(fakeConsole, input, readLine, readLine);
  } catch (ex) {
    exitCode = 1;
    const x = ex as Error;
    stderr += `${x?.name ?? 'Error'}: ${x?.message ?? String(ex)}\n`;
  }
  self.postMessage({ stdout, stderr, exitCode, timeMs: Math.round(performance.now() - start) });
};
