import type { RunResult } from '../lib/runners';
import { Loader2, Terminal } from 'lucide-react';

export default function OutputPanel({ result, running }: { result: RunResult | null; running: boolean }) {
  return (
    <div className="flex h-full flex-col bg-zinc-950">
      <div className="flex items-center gap-2 border-b border-zinc-800 px-3 py-1.5 text-xs text-zinc-400">
        <Terminal className="size-3.5" /> Output
        {result && !running && (
          <span className={`ml-auto ${result.exitCode === 0 ? 'text-emerald-400' : 'text-red-400'}`}>
            exit {result.exitCode} · {result.timeMs} ms
          </span>
        )}
      </div>
      <pre className="flex-1 overflow-auto whitespace-pre-wrap break-words p-3 font-mono text-[13px] leading-relaxed">
        {running && (
          <span className="flex items-center gap-2 text-zinc-400">
            <Loader2 className="size-4 animate-spin" /> Esecuzione in corso…
          </span>
        )}
        {!running && !result && <span className="text-zinc-600">Premi “Esegui” (Ctrl+Invio) per avviare il programma.</span>}
        {!running && result && (
          <>
            <span className="text-zinc-100">{result.stdout}</span>
            {result.stderr && <span className="text-red-400">{result.stderr}</span>}
            {!result.stdout && !result.stderr && <span className="text-zinc-600">(nessun output)</span>}
          </>
        )}
      </pre>
    </div>
  );
}
