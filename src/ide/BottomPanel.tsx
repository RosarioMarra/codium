import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { AlertCircle, AlertTriangle, Ban, ChevronDown, Copy, Info, Loader2, Play, Square, Trash2, CornerDownLeft } from 'lucide-react';
import { useIde, type PanelTab } from './context';
import { useTerminal, TerminalBuffer, type Chunk } from './terminal';
import { IconButton } from '../components/ui';
import { evalRepl, pythonInteractive, type ReplLang } from '../lib/runners';
import { FileIcon } from './FileIcon';
import { toast } from '../lib/toast';

export default function BottomPanel({ tab, setTab, onClose }: { tab: PanelTab; setTab: (t: PanelTab) => void; onClose: () => void }) {
  const ide = useIde();
  const errors = ide.problems.filter((p) => p.severity === 'error').length;
  const warnings = ide.problems.filter((p) => p.severity === 'warning').length;
  const tabBtn = (id: PanelTab, label: string, badge?: number) => (
    <button
      role="tab"
      aria-selected={tab === id}
      onClick={() => setTab(id)}
      className={`relative flex h-full items-center gap-1.5 px-1 text-[11px] font-medium uppercase tracking-wider ${tab === id ? 'text-ide-fg' : 'text-ide-dim hover:text-ide-muted'}`}
    >
      {label}
      {!!badge && <span className="rounded-full bg-ide-active px-1.5 text-[10px] text-ide-fg">{badge}</span>}
      {tab === id && <span className="absolute inset-x-0 bottom-0 h-px bg-ide-accent" />}
    </button>
  );
  return (
    <div className="flex h-full flex-col bg-ide-panel">
      <div className="flex h-9 shrink-0 items-center gap-4 border-b border-ide-border px-3" role="tablist">
        {tabBtn('terminal', 'Terminale')}
        {tabBtn('console', 'Console')}
        {tabBtn('problems', 'Problemi', errors + warnings)}
        <div className="ml-auto flex items-center gap-0.5">
          {tab === 'terminal' && (
            <>
              {ide.running ? (
                <IconButton title="Interrompi (Shift+F5)" onClick={ide.stop}><Square className="size-3.5 fill-ide-err text-ide-err" /></IconButton>
              ) : (
                <IconButton title="Esegui (Ctrl+Invio)" onClick={() => ide.run()} disabled={!ide.runTarget}><Play className="size-4 fill-ide-ok text-ide-ok" /></IconButton>
              )}
              <IconButton title="Copia output" onClick={() => { void navigator.clipboard.writeText(ide.term.text()); toast('Output copiato'); }}><Copy className="size-4" /></IconButton>
              <IconButton title="Pulisci terminale" onClick={() => ide.term.clear()}><Ban className="size-4" /></IconButton>
            </>
          )}
          <IconButton title="Nascondi pannello (Ctrl+J)" onClick={onClose}><ChevronDown className="size-4" /></IconButton>
        </div>
      </div>
      <div className="min-h-0 flex-1">
        {tab === 'terminal' && <TerminalView />}
        {tab === 'console' && <ConsoleView />}
        {tab === 'problems' && <ProblemsView />}
      </div>
    </div>
  );
}

function Chunks({ chunks }: { chunks: Chunk[] }) {
  return (
    <>
      {chunks.map((c, i) =>
        c.k === 'table' ? (
          <div key={i} className="my-1.5 max-w-full overflow-auto">
            <table className="border-collapse text-xs">
              <thead>
                <tr>{c.columns.map((h, j) => <th key={j} className="border border-ide-border bg-ide-raised px-2 py-1 text-left font-semibold">{h}</th>)}</tr>
              </thead>
              <tbody>
                {c.rows.slice(0, 1000).map((r, j) => (
                  <tr key={j} className="odd:bg-ide-hover/40">{r.map((v, k) => <td key={k} className="border border-ide-border px-2 py-0.5">{v === null ? <span className="text-ide-dim italic">NULL</span> : String(v)}</td>)}</tr>
                ))}
              </tbody>
            </table>
            <div className="mt-0.5 text-[11px] text-ide-dim">{c.rows.length} {c.rows.length === 1 ? 'riga' : 'righe'}{c.rows.length > 1000 ? ' (mostrate 1000)' : ''}</div>
          </div>
        ) : (
          <span
            key={i}
            className={
              c.k === 'err' ? 'text-ide-err' : c.k === 'sys' ? 'text-ide-dim italic' : c.k === 'cmd' ? 'font-semibold text-ide-accent' : c.k === 'in' ? 'text-ide-ok' : c.k === 'ok' ? 'text-ide-ok' : ''
            }
          >
            {c.s}
          </span>
        ),
      )}
    </>
  );
}

function useAutoScroll(dep: unknown) {
  const ref = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  useEffect(() => {
    const el = ref.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [dep]);
  const onScroll = () => {
    const el = ref.current;
    if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
  };
  return { ref, onScroll };
}

function TerminalView() {
  const ide = useIde();
  const chunks = useTerminal(ide.term);
  const { ref, onScroll } = useAutoScroll([chunks, ide.waitingInput]);
  const [value, setValue] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const history = useRef<string[]>([]);
  const hIdx = useRef(-1);

  useEffect(() => {
    if (ide.waitingInput !== null) inputRef.current?.focus();
  }, [ide.waitingInput]);

  const submit = () => {
    ide.term.write('in', value + '\n');
    if (value) history.current.unshift(value);
    hIdx.current = -1;
    ide.sendInput(value);
    setValue('');
  };

  return (
    <div
      ref={ref}
      onScroll={onScroll}
      onClick={() => ide.waitingInput !== null && window.getSelection()?.isCollapsed && inputRef.current?.focus()}
      className="h-full overflow-auto px-4 py-2 font-mono text-[13px] leading-[1.45] whitespace-pre-wrap break-words"
      data-testid="terminal"
    >
      {!chunks.length && !ide.running && (
        <div className="text-ide-dim not-italic">
          Premi <span className="text-ide-muted">Ctrl+Invio</span> o <span className="text-ide-muted">F5</span> per eseguire{ide.runTarget ? <> <span className="text-ide-muted">{ide.runTarget}</span></> : ''}.
          {'\n'}Il programma può chiedere input: scrivi qui la risposta e premi Invio.
        </div>
      )}
      <Chunks chunks={chunks} />
      {ide.waitingInput !== null && (
        <span className="inline-flex w-full items-center">
          <input
            ref={inputRef}
            value={value}
            aria-label="Input del programma"
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); submit(); }
              else if (e.key === 'ArrowUp' && history.current.length) {
                e.preventDefault();
                hIdx.current = Math.min(hIdx.current + 1, history.current.length - 1);
                setValue(history.current[hIdx.current]);
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                hIdx.current = Math.max(hIdx.current - 1, -1);
                setValue(hIdx.current >= 0 ? history.current[hIdx.current] : '');
              } else if (e.key === 'd' && e.ctrlKey) { e.preventDefault(); ide.term.write('sys', '^D\n'); ide.sendInput(null); }
            }}
            className="min-w-0 flex-1 bg-transparent font-mono text-ide-ok caret-ide-ok outline-none"
            spellCheck={false}
            autoComplete="off"
          />
          <CornerDownLeft className="size-3.5 text-ide-dim" />
        </span>
      )}
      {ide.running && ide.waitingInput === null && <Loader2 className="mt-1 size-3.5 animate-spin text-ide-dim" />}
    </div>
  );
}

const REPL_LANGS: { id: ReplLang; label: string; hint: string }[] = [
  { id: 'python', label: 'Python', hint: 'Le variabili dell’ultima esecuzione sono disponibili qui' },
  { id: 'javascript', label: 'JavaScript', hint: 'Valuta espressioni JavaScript (anche con await)' },
  { id: 'sql', label: 'SQLite', hint: 'Interroga il database dell’ultima esecuzione SQL' },
];

const consoleBuf = new TerminalBuffer();

function ConsoleView() {
  const ide = useIde();
  const language = ide.ws.getState().language;
  const [lang, setLang] = useState<ReplLang>(language === 'javascript' || language === 'typescript' || language === 'web' ? 'javascript' : language === 'sql' ? 'sql' : 'python');
  const chunks = useTerminal(consoleBuf);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const history = useRef<string[]>([]);
  const hIdx = useRef(-1);
  const { ref, onScroll } = useAutoScroll(chunks);
  const prompt = lang === 'python' ? '>>> ' : lang === 'sql' ? 'sql> ' : '> ';

  const submit = async () => {
    const c = code;
    if (!c.trim()) return;
    history.current.unshift(c);
    hIdx.current = -1;
    setCode('');
    consoleBuf.write('cmd', prompt + c.replace(/\n/g, '\n... ') + '\n');
    setBusy(true);
    const r = await evalRepl(lang, c, {
      onOut: (s) => consoleBuf.write('out', s), onErr: (s) => consoleBuf.write('err', s), onSys: (s) => consoleBuf.write('sys', s),
      onTable: (columns, rows) => consoleBuf.push({ k: 'table', columns, rows }),
    });
    setBusy(false);
    if (r.s) consoleBuf.write(r.ok ? 'ok' : 'err', r.s + '\n');
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void submit(); }
    else if (e.key === 'ArrowUp' && !code.includes('\n') && history.current.length) {
      e.preventDefault();
      hIdx.current = Math.min(hIdx.current + 1, history.current.length - 1);
      setCode(history.current[hIdx.current]);
    } else if (e.key === 'ArrowDown' && !code.includes('\n')) {
      e.preventDefault();
      hIdx.current = Math.max(hIdx.current - 1, -1);
      setCode(hIdx.current >= 0 ? history.current[hIdx.current] : '');
    } else if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); consoleBuf.clear(); }
  };

  return (
    <div className="flex h-full flex-col">
      <div ref={ref} onScroll={onScroll} className="min-h-0 flex-1 overflow-auto px-4 py-2 font-mono text-[13px] leading-[1.45] whitespace-pre-wrap break-words">
        {!chunks.length && <div className="text-ide-dim">{REPL_LANGS.find((l) => l.id === lang)?.hint}. Invio per eseguire, Shift+Invio per andare a capo.{lang === 'python' && !pythonInteractive ? '' : ''}</div>}
        <Chunks chunks={chunks} />
      </div>
      <div className="flex items-start gap-2 border-t border-ide-border px-3 py-1.5">
        <select
          value={lang}
          onChange={(e) => setLang(e.target.value as ReplLang)}
          aria-label="Linguaggio della console"
          className="rounded border border-ide-border bg-ide-input px-1 py-0.5 text-xs text-ide-muted"
        >
          {REPL_LANGS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
        </select>
        <span className="pt-0.5 font-mono text-[13px] text-ide-accent">{prompt.trim()}</span>
        <textarea
          value={code}
          onChange={(e) => setCode(e.target.value)}
          onKeyDown={onKey}
          rows={Math.min(6, code.split('\n').length)}
          placeholder="Scrivi un'espressione…"
          aria-label="Console"
          spellCheck={false}
          className="min-w-0 flex-1 resize-none bg-transparent pt-0.5 font-mono text-[13px] text-ide-fg outline-none placeholder:text-ide-dim"
        />
        {busy && <Loader2 className="mt-1 size-3.5 animate-spin text-ide-dim" />}
        <IconButton title="Pulisci console (Ctrl+L)" onClick={() => consoleBuf.clear()}><Trash2 className="size-3.5" /></IconButton>
      </div>
    </div>
  );
}

function ProblemsView() {
  const ide = useIde();
  const groups = useMemo(() => {
    const m = new Map<string, typeof ide.problems>();
    for (const p of ide.problems) m.set(p.path, [...(m.get(p.path) ?? []), p]);
    return [...m.entries()];
  }, [ide.problems]);
  if (!groups.length) return <div className="p-4 text-sm text-ide-dim">Nessun problema rilevato nell’area di lavoro. 🎉</div>;
  return (
    <div className="h-full overflow-auto py-1 text-[13px]">
      {groups.map(([path, list]) => (
        <div key={path}>
          <div className="flex items-center gap-1.5 px-3 py-1 font-medium">
            <FileIcon path={path} className="size-3.5" />
            {path}
            <span className="rounded-full bg-ide-active px-1.5 text-[10px]">{list.length}</span>
          </div>
          {list.map((p, i) => (
            <button
              key={i}
              onClick={() => ide.ws.open(path, { line: p.line, column: p.column })}
              className="flex w-full items-start gap-2 py-0.5 pl-8 pr-3 text-left hover:bg-ide-hover"
            >
              {p.severity === 'error' ? <AlertCircle className="mt-0.5 size-3.5 shrink-0 text-ide-err" /> : p.severity === 'warning' ? <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-ide-warn" /> : <Info className="mt-0.5 size-3.5 shrink-0 text-sky-400" />}
              <span className="flex-1">{p.message}</span>
              <span className="shrink-0 text-ide-dim">{p.source ? `${p.source} ` : ''}[{p.line}, {p.column}]</span>
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

