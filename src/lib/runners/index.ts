import { transform } from 'sucrase';
import { getLanguage } from '../languages';

export interface RunFile { name: string; content: string }
export interface RunRequest {
  language: string;
  files: RunFile[]; // il primo file è il punto di ingresso
  stdin?: string;
  timeoutMs?: number;
}
export interface RunResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  timeMs: number;
  compileOutput?: string;
  timedOut?: boolean;
}

const PISTON_URL = (import.meta.env.VITE_PISTON_URL as string | undefined)?.replace(/\/$/, '') ?? '';
// Runtime WebAssembly inclusi nell'app (copiati da scripts/copy-runtimes.mjs)
const runtimeUrl = (p: string) => new URL(`runtimes/${p}`, document.baseURI).href;

let pyWorker: Worker | null = null;
const newPyWorker = () => new Worker(new URL('./python.worker.ts', import.meta.url), { type: 'module' });

function runInWorker<T>(worker: Worker, msg: unknown, timeoutMs: number, onTimeout: () => void): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      onTimeout();
      resolve(null);
    }, timeoutMs);
    worker.onmessage = (e) => {
      clearTimeout(timer);
      resolve(e.data as T);
    };
    worker.onerror = (e) => {
      clearTimeout(timer);
      resolve({ stdout: '', stderr: String(e.message), exitCode: 1, timeMs: 0 } as T);
    };
    worker.postMessage(msg);
  });
}

const timeoutResult = (ms: number): RunResult => ({
  stdout: '',
  stderr: `Tempo limite superato (${ms / 1000}s). Controlla eventuali cicli infiniti.\n`,
  exitCode: 124,
  timeMs: ms,
  timedOut: true,
});

async function runJs(code: string, stdin: string, timeoutMs: number): Promise<RunResult> {
  const w = new Worker(new URL('./js.worker.ts', import.meta.url), { type: 'module' });
  const r = await runInWorker<RunResult>(w, { code, stdin }, timeoutMs, () => w.terminate());
  w.terminate();
  return r ?? timeoutResult(timeoutMs);
}

async function runPython(files: RunFile[], stdin: string, timeoutMs: number): Promise<RunResult> {
  if (!pyWorker) pyWorker = newPyWorker();
  // Il primo avvio scarica Pyodide: concediamo più tempo
  const r = await runInWorker<RunResult>(
    pyWorker,
    { files, main: files[0].name, stdin, baseUrl: runtimeUrl('pyodide/') },
    timeoutMs + 60_000,
    () => {
      pyWorker?.terminate();
      pyWorker = null;
    },
  );
  if (r && r.timeMs > timeoutMs) {
    // Esecuzione troppo lunga anche se terminata
    return { ...r, timedOut: true, stderr: r.stderr + `\nTempo limite superato (${timeoutMs / 1000}s).\n` };
  }
  return r ?? timeoutResult(timeoutMs);
}

async function runSql(code: string, timeoutMs: number): Promise<RunResult> {
  const w = new Worker(new URL('./sql.worker.ts', import.meta.url), { type: 'module' });
  const r = await runInWorker<RunResult>(w, { code, wasmUrl: runtimeUrl('sql-wasm.wasm') }, timeoutMs + 5000, () => w.terminate());
  w.terminate();
  return r ?? timeoutResult(timeoutMs);
}

async function runRemote(language: string, files: RunFile[], stdin: string, timeoutMs: number): Promise<RunResult> {
  if (!PISTON_URL) {
    return {
      stdout: '',
      stderr:
        `L'esecuzione di ${getLanguage(language).label} richiede un server di esecuzione.\n` +
        'Imposta VITE_PISTON_URL nel file .env (vedi README).\n',
      exitCode: 1,
      timeMs: 0,
    };
  }
  const lang = getLanguage(language);
  const start = performance.now();
  try {
    const res = await fetch(`${PISTON_URL}/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        language: lang.piston,
        version: '*',
        files,
        stdin,
        run_timeout: timeoutMs,
        compile_timeout: 15000,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.message ?? `HTTP ${res.status}`);
    const compile = data.compile;
    if (compile && compile.code !== 0) {
      return {
        stdout: compile.stdout ?? '',
        stderr: compile.stderr || compile.output || 'Errore di compilazione',
        exitCode: compile.code ?? 1,
        timeMs: Math.round(performance.now() - start),
        compileOutput: compile.output,
      };
    }
    const run = data.run ?? {};
    const timedOut = run.signal === 'SIGKILL';
    return {
      stdout: run.stdout ?? '',
      stderr: (run.stderr ?? '') + (timedOut ? `\nProcesso terminato (tempo o memoria esauriti).\n` : ''),
      exitCode: run.code ?? (timedOut ? 124 : 0),
      timeMs: Math.round(performance.now() - start),
      timedOut,
    };
  } catch (ex) {
    return {
      stdout: '',
      stderr: `Server di esecuzione non raggiungibile: ${(ex as Error).message}\n`,
      exitCode: 1,
      timeMs: 0,
    };
  }
}

export async function runCode(req: RunRequest): Promise<RunResult> {
  const stdin = req.stdin ?? '';
  const timeoutMs = req.timeoutMs ?? 10_000;
  const files = req.files.length ? req.files : [{ name: getLanguage(req.language).mainFile, content: '' }];
  switch (req.language) {
    case 'javascript':
      return runJs(files[0].content, stdin, timeoutMs);
    case 'typescript': {
      try {
        const js = transform(files[0].content, { transforms: ['typescript'], disableESTransforms: true }).code;
        return runJs(js, stdin, timeoutMs);
      } catch (ex) {
        return { stdout: '', stderr: `Errore di sintassi TypeScript: ${(ex as Error).message}\n`, exitCode: 1, timeMs: 0 };
      }
    }
    case 'python':
      return runPython(files, stdin, timeoutMs);
    case 'sql':
      return runSql(files[0].content, timeoutMs);
    default:
      return runRemote(req.language, files, stdin, timeoutMs);
  }
}

export const remoteConfigured = Boolean(PISTON_URL);
