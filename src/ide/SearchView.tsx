import { useEffect, useMemo, useState } from 'react';
import { CaseSensitive, ChevronRight, Regex, WholeWord, Replace, ReplaceAll } from 'lucide-react';
import { useIde, useWs } from './context';
import { FileIcon } from './FileIcon';
import { IconButton } from '../components/ui';
import { toast } from '../lib/toast';

interface Hit { line: number; col: number; endCol: number; text: string; start: number }

export default function SearchView() {
  const { ws } = useIde();
  const paths = useWs((s) => s.paths);
  const [q, setQ] = useState('');
  const [rep, setRep] = useState('');
  const [showRep, setShowRep] = useState(false);
  const [cs, setCs] = useState(false);
  const [word, setWord] = useState(false);
  const [rx, setRx] = useState(false);
  const [include, setInclude] = useState('');
  const [tick, setTick] = useState(0);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  useEffect(() => {
    let t = 0;
    const h = () => { clearTimeout(t); t = window.setTimeout(() => setTick((x) => x + 1), 300); };
    ws.session.doc.on('update', h);
    return () => { clearTimeout(t); ws.session.doc.off('update', h); };
  }, [ws]);

  const { results, error, total } = useMemo(() => {
    if (!q) return { results: [] as [string, Hit[]][], error: null, total: 0 };
    let re: RegExp;
    try {
      const src = rx ? q : q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      re = new RegExp(word ? `\\b${src}\\b` : src, cs ? 'g' : 'gi');
    } catch (ex) {
      return { results: [], error: (ex as Error).message, total: 0 };
    }
    const inc = include.split(',').map((s) => s.trim()).filter(Boolean);
    const out: [string, Hit[]][] = [];
    let total = 0;
    for (const p of paths) {
      if (inc.length && !inc.some((i) => p.includes(i.replace(/\*/g, '')))) continue;
      const lines = ws.content(p).split('\n');
      const hits: Hit[] = [];
      lines.forEach((l, i) => {
        re.lastIndex = 0;
        let m: RegExpExecArray | null;
        while ((m = re.exec(l)) && hits.length < 500) {
          if (!m[0].length) { re.lastIndex++; continue; }
          hits.push({ line: i + 1, col: m.index + 1, endCol: m.index + 1 + m[0].length, text: l, start: m.index });
        }
      });
      if (hits.length) { out.push([p, hits]); total += hits.length; }
    }
    return { results: out, error: null, total };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, cs, word, rx, include, paths, tick, ws]);

  const replaceIn = (path: string) => {
    const m = ws.getModel(path);
    if (!m) return 0;
    const matches = m.findMatches(q, false, rx, cs, word ? ' \t\n.,;:(){}[]<>"\'`=+-*/!?' : null, true);
    if (!matches.length) return 0;
    m.pushEditOperations([], matches.map((x) => ({ range: x.range, text: rx && x.matches ? x.matches[0].replace(new RegExp(q, cs ? '' : 'i'), rep) : rep })), () => null);
    return matches.length;
  };
  const replaceAll = () => {
    let n = 0;
    for (const [p] of results) n += replaceIn(p);
    toast(`${n} sostituzioni in ${results.length} file`, 'ok');
  };

  const toggleBtn = (on: boolean, set: (v: boolean) => void, title: string, icon: React.ReactNode) => (
    <button title={title} aria-pressed={on} onClick={() => set(!on)} className={`flex size-5 items-center justify-center rounded ${on ? 'bg-ide-accent/30 text-ide-fg ring-1 ring-ide-accent' : 'text-ide-dim hover:text-ide-fg'}`}>{icon}</button>
  );

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-9 shrink-0 items-center px-4 text-[11px] font-semibold uppercase tracking-wider text-ide-muted">Cerca</div>
      <div className="space-y-1.5 px-3 pb-2">
        <div className="flex gap-1">
          <button onClick={() => setShowRep(!showRep)} className="flex w-4 items-start pt-1.5 text-ide-dim" aria-label="Mostra sostituisci">
            <ChevronRight className={`size-3.5 transition ${showRep ? 'rotate-90' : ''}`} />
          </button>
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center rounded border border-ide-border bg-ide-input pr-1 focus-within:border-ide-accent">
              <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cerca" aria-label="Cerca nei file" className="min-w-0 flex-1 bg-transparent px-2 py-1 text-[13px] outline-none" />
              <div className="flex gap-0.5">
                {toggleBtn(cs, setCs, 'Maiuscole/minuscole', <CaseSensitive className="size-3.5" />)}
                {toggleBtn(word, setWord, 'Parola intera', <WholeWord className="size-3.5" />)}
                {toggleBtn(rx, setRx, 'Espressione regolare', <Regex className="size-3.5" />)}
              </div>
            </div>
            {showRep && (
              <div className="flex items-center gap-1">
                <input value={rep} onChange={(e) => setRep(e.target.value)} placeholder="Sostituisci" aria-label="Sostituisci con" className="min-w-0 flex-1 rounded border border-ide-border bg-ide-input px-2 py-1 text-[13px] outline-none focus:border-ide-accent" />
                <IconButton title="Sostituisci tutto" disabled={!total} onClick={replaceAll}><ReplaceAll className="size-4" /></IconButton>
              </div>
            )}
            <input value={include} onChange={(e) => setInclude(e.target.value)} placeholder="File da includere (es. .py, src/)" aria-label="File da includere" className="w-full rounded border border-ide-border bg-ide-input px-2 py-1 text-xs outline-none focus:border-ide-accent" />
          </div>
        </div>
        {error && <p className="text-xs text-ide-err">{error}</p>}
        {q && !error && <p className="text-xs text-ide-dim">{total ? `${total} risultati in ${results.length} file` : 'Nessun risultato'}</p>}
      </div>
      <div className="min-h-0 flex-1 overflow-auto pb-6 text-[13px]">
        {results.map(([p, hits]) => (
          <div key={p}>
            <div className="group flex h-[22px] cursor-pointer items-center gap-1 px-2 hover:bg-ide-hover" onClick={() => setCollapsed((c) => { const n = new Set(c); if (n.has(p)) n.delete(p); else n.add(p); return n; })}>
              <ChevronRight className={`size-3.5 shrink-0 text-ide-dim transition ${collapsed.has(p) ? '' : 'rotate-90'}`} />
              <FileIcon path={p} className="size-3.5" />
              <span className="truncate">{p.split('/').pop()}</span>
              <span className="truncate text-xs text-ide-dim">{p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : ''}</span>
              {showRep && <button title="Sostituisci nel file" className="ml-auto hidden group-hover:block" onClick={(e) => { e.stopPropagation(); replaceIn(p); }}><Replace className="size-3.5" /></button>}
              <span className={`${showRep ? '' : 'ml-auto'} rounded-full bg-ide-active px-1.5 text-[10px]`}>{hits.length}</span>
            </div>
            {!collapsed.has(p) && hits.slice(0, 200).map((h, i) => {
              const from = Math.max(0, h.start - 30);
              return (
                <button
                  key={i}
                  onClick={() => ws.open(p, { line: h.line, column: h.col, endColumn: h.endCol, preview: true, focus: false })}
                  className="block w-full truncate py-0.5 pl-9 pr-2 text-left text-xs hover:bg-ide-hover"
                  title={`Riga ${h.line}`}
                >
                  <span className="text-ide-dim">{from > 0 ? '…' : ''}{h.text.slice(from, h.start).trimStart()}</span>
                  <span className={`rounded-sm ${showRep && rep !== undefined ? 'bg-ide-err/30 line-through' : 'bg-ide-warn/30 text-ide-fg'}`}>{h.text.slice(h.start, h.start + h.endCol - h.col)}</span>
                  {showRep && <span className="rounded-sm bg-ide-ok/30">{rep}</span>}
                  <span className="text-ide-dim">{h.text.slice(h.start + h.endCol - h.col, h.start + 80)}</span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
