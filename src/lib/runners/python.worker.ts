/// <reference lib="webworker" />
// Esegue Python nel browser tramite Pyodide (WebAssembly).

interface RunMsg { files: { name: string; content: string }[]; main: string; stdin: string; baseUrl: string }

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let pyodide: any = null;

async function load(baseUrl: string) {
  if (pyodide) return pyodide;
  const mod = await import(/* @vite-ignore */ `${baseUrl}pyodide.mjs`);
  pyodide = await mod.loadPyodide({ indexURL: baseUrl });
  return pyodide;
}

self.onmessage = async (e: MessageEvent<RunMsg>) => {
  const { files, main, stdin, baseUrl } = e.data;
  let stdout = '';
  let stderr = '';
  let exitCode = 0;
  try {
    const py = await load(baseUrl);
    const lines = stdin.length ? stdin.replace(/\r\n/g, '\n').split('\n') : [];
    py.setStdin({ stdin: () => (lines.length ? lines.shift() : undefined) });
    py.setStdout({ batched: (s: string) => { stdout += s + '\n'; } });
    py.setStderr({ batched: (s: string) => { stderr += s + '\n'; } });

    const dir = '/home/pyodide/project';
    py.FS.mkdirTree(dir);
    for (const f of files) {
      const full = `${dir}/${f.name}`;
      py.FS.mkdirTree(full.substring(0, full.lastIndexOf('/')));
      py.FS.writeFile(full, f.content);
    }
    const src = files.find((f) => f.name === main)?.content ?? '';
    await py.loadPackagesFromImports(src).catch(() => undefined);

    const start = performance.now();
    try {
      py.runPython(
        `import os, sys, importlib\nos.chdir(${JSON.stringify(dir)})\nif ${JSON.stringify(dir)} not in sys.path: sys.path.insert(0, ${JSON.stringify(dir)})\nimportlib.invalidate_caches()\nfor _m in [m for m in list(sys.modules) if getattr(sys.modules[m], '__file__', '') and str(sys.modules[m].__file__).startswith(${JSON.stringify(dir)})]:\n    del sys.modules[_m]`,
      );
      py.globals.set('__codium_src', src);
      py.runPython(`exec(compile(__codium_src, ${JSON.stringify(main)}, 'exec'), {'__name__': '__main__'})`);
    } catch (ex) {
      exitCode = 1;
      const msg = String((ex as Error)?.message ?? ex);
      // Mostra solo la parte rilevante del traceback
      const idx = msg.indexOf(`File "${main}"`);
      stderr += (idx >= 0 ? 'Traceback (most recent call last):\n  ' + msg.slice(idx) : msg) + '\n';
    }
    self.postMessage({ stdout, stderr, exitCode, timeMs: Math.round(performance.now() - start) });
  } catch (ex) {
    self.postMessage({ stdout, stderr: `Impossibile avviare Python: ${String((ex as Error)?.message ?? ex)}\n`, exitCode: 1, timeMs: 0 });
  }
};
