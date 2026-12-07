/// <reference lib="webworker" />
// Esegue Python nel browser con Pyodide (WebAssembly).
// - output in streaming
// - input() interattivo tramite JSPI (pyodide.ffi.run_sync) se il browser lo supporta,
//   altrimenti legge dall'input predefinito
// - console REPL nello spazio dei nomi dell'ultima esecuzione
// - pacchetti (numpy, pandas…) caricati automaticamente dagli import
import type { WorkerIn, WorkerOut } from './protocol';

const post = (m: WorkerOut) => self.postMessage(m);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let py: any = null;
let pendingInput: ((s: string | null) => void) | null = null;
const PROJECT = '/home/pyodide/project';
const PACKAGES_CDN = 'https://cdn.jsdelivr.net/pyodide/v0.29.5/full/';

async function load(baseUrl: string) {
  if (py) return py;
  post({ t: 'sys', s: 'Avvio di Python (Pyodide)…\n' });
  const mod = await import(/* @vite-ignore */ `${baseUrl}pyodide.mjs`);
  py = await mod.loadPyodide({ indexURL: baseUrl, packageBaseUrl: PACKAGES_CDN });
  const dec = new TextDecoder();
  py.setStdout({ write: (b: Uint8Array) => { post({ t: 'out', s: dec.decode(b, { stream: true }) }); return b.length; }, isatty: true });
  py.setStderr({ write: (b: Uint8Array) => { post({ t: 'err', s: dec.decode(b, { stream: true }) }); return b.length; }, isatty: true });
  py.globals.set('__codium_ask', (prompt: string) => {
    post({ t: 'input', prompt });
    return new Promise<string | null>((res) => { pendingInput = res; });
  });
  py.runPython(`
import builtins, sys, io
from pyodide.ffi import run_sync, can_run_sync

__codium_lines = []
__codium_interactive = True

def __codium_input(prompt=''):
    prompt = str(prompt)
    sys.stdout.flush()
    if __codium_lines:
        v = __codium_lines.pop(0)
        sys.stdout.write(prompt + v + '\\n')
        return v
    if __codium_interactive and can_run_sync():
        v = run_sync(__codium_ask(prompt))
        if v is None:
            raise KeyboardInterrupt()
        return v
    sys.stdout.write(prompt)
    raise EOFError("nessun input disponibile: scrivi i valori nel campo 'Input predefinito'")

class __CodiumStdin(io.TextIOBase):
    def readable(self): return True
    def readline(self, size=-1):
        try:
            return __codium_input() + '\\n'
        except EOFError:
            return ''
    def read(self, size=-1):
        out = []
        while True:
            l = self.readline()
            if not l: break
            out.append(l)
        return ''.join(out)

builtins.input = __codium_input
sys.stdin = __CodiumStdin()
`);
  return py;
}

function tracebackFor(msg: string, entry: string) {
  // Nasconde i frame interni di Pyodide
  const idx = msg.indexOf(`File "${entry}"`);
  const idx2 = msg.indexOf(`File "${PROJECT}`);
  const cut = [idx, idx2].filter((i) => i >= 0).sort((a, b) => a - b)[0];
  return (cut !== undefined ? 'Traceback (most recent call last):\n  ' + msg.slice(cut) : msg).replaceAll(PROJECT + '/', '');
}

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
      const p = await load(m.baseUrl!);
      p.globals.set('__codium_code', m.code);
      const r = await p.runPythonAsync(`
from pyodide.code import eval_code_async
__codium_ns = globals().get('__codium_ns') or {'__name__': '__main__'}
globals()['__codium_ns'] = __codium_ns
__r = await eval_code_async(__codium_code, __codium_ns, return_mode='last_expr', filename='<console>')
None if __r is None else repr(__r)
`);
      post({ t: 'repl', id: m.id, ok: true, s: r ?? '' });
    } catch (ex) {
      const msg = String((ex as Error)?.message ?? ex);
      const i = msg.indexOf('File "<console>"');
      post({ t: 'repl', id: m.id, ok: false, s: (i >= 0 ? msg.slice(i) : msg).trimEnd() });
    }
    return;
  }
  if (m.t !== 'run') return;
  let p;
  try {
    p = await load(m.baseUrl!);
  } catch (ex) {
    post({ t: 'err', s: `Impossibile avviare Python: ${String((ex as Error)?.message ?? ex)}\n` });
    post({ t: 'done', code: 1, ms: 0 });
    return;
  }
  for (const f of m.files) {
    const full = `${PROJECT}/${f.path}`;
    p.FS.mkdirTree(full.substring(0, full.lastIndexOf('/')));
    p.FS.writeFile(full, f.content);
  }
  const src = m.files.find((f) => f.path === m.entry)?.content ?? '';
  const lines = m.stdin ? m.stdin.replace(/\r\n/g, '\n').split('\n') : [];
  if (lines.length && lines[lines.length - 1] === '') lines.pop();
  p.globals.set('__codium_src', src);
  p.globals.set('__codium_entry', m.entry);
  p.globals.set('__codium_preset', p.toPy(lines));
  p.globals.set('__codium_inter', m.interactive);

  // Pacchetti di terze parti (numpy, pandas…): scaricati alla prima importazione
  try {
    const all = m.files.filter((f) => f.path.endsWith('.py')).map((f) => f.content).join('\n');
    const before = Object.keys(p.loadedPackages).length;
    await p.loadPackagesFromImports(all, { messageCallback: (s: string) => post({ t: 'sys', s: s + '\n' }), errorCallback: (s: string) => post({ t: 'sys', s: s + '\n' }) });
    if (Object.keys(p.loadedPackages).length > before) post({ t: 'sys', s: 'Pacchetti pronti.\n' });
  } catch (ex) {
    post({ t: 'sys', s: `Impossibile scaricare alcuni pacchetti: ${String((ex as Error)?.message ?? ex)}\n` });
  }

  const start = performance.now();
  let code = 0;
  try {
    await p.runPythonAsync(`
import os, sys, importlib
os.chdir(${JSON.stringify(PROJECT)})
_d = os.path.join(${JSON.stringify(PROJECT)}, os.path.dirname(__codium_entry))
for _p in (${JSON.stringify(PROJECT)}, _d):
    if _p not in sys.path: sys.path.insert(0, _p)
importlib.invalidate_caches()
for _m in [m for m in list(sys.modules) if str(getattr(sys.modules[m], '__file__', '') or '').startswith(${JSON.stringify(PROJECT)})]:
    del sys.modules[_m]
__codium_lines[:] = list(__codium_preset)
__codium_interactive = bool(__codium_inter)
__codium_ns = {'__name__': '__main__', '__file__': __codium_entry}
globals()['__codium_ns'] = __codium_ns
`);
    await p.runPythonAsync(`
from pyodide.code import eval_code_async
await eval_code_async(__codium_src, __codium_ns, filename=__codium_entry)
`);
  } catch (ex) {
    const msg = String((ex as Error)?.message ?? ex);
    if (/KeyboardInterrupt\s*$/.test(msg)) post({ t: 'sys', s: 'Interrotto.\n' });
    else post({ t: 'err', s: tracebackFor(msg, m.entry) + '\n' });
    if (/SystemExit/.test(msg)) code = 0;
    else code = 1;
  }
  try {
    p.runPython('import sys; sys.stdout.flush(); sys.stderr.flush()');
  } catch { /* ignorato */ }
  post({ t: 'done', code, ms: Math.round(performance.now() - start) });
};
post({ t: 'ready' });
