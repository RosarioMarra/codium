import { useEffect, useMemo, useRef, useState } from 'react';
import { CornerDownLeft } from 'lucide-react';
import { useIde, useWs } from './context';
import { FileIcon } from './FileIcon';
import { Kbd } from '../components/ui';

export type PaletteMode = 'files' | 'commands' | 'line';

/** Punteggio di corrispondenza approssimata (sottosequenza). */
function fuzzy(q: string, s: string): number {
  if (!q) return 1;
  const ql = q.toLowerCase();
  const sl = s.toLowerCase();
  const idx = sl.indexOf(ql);
  if (idx >= 0) return 1000 - idx - sl.length * 0.1 + (idx === 0 || sl[idx - 1] === '/' ? 200 : 0);
  let score = 0;
  let j = 0;
  let prev = -2;
  for (let i = 0; i < sl.length && j < ql.length; i++) {
    if (sl[i] === ql[j]) {
      score += i === prev + 1 ? 5 : 1;
      prev = i;
      j++;
    }
  }
  return j === ql.length ? score : -1;
}

export default function Palette({ mode, onClose }: { mode: PaletteMode; onClose: () => void }) {
  const ide = useIde();
  const paths = useWs((s) => s.paths);
  const tabs = useWs((s) => s.tabs);
  const [q, setQ] = useState(mode === 'commands' ? '>' : mode === 'line' ? ':' : '');
  const [sel, setSel] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const cur = q.startsWith('>') ? 'commands' : q.startsWith(':') ? 'line' : 'files';
  const term = cur === 'files' ? q.trim() : q.slice(1).trim();

  const items = useMemo(() => {
    if (cur === 'commands') {
      return ide.commands
        .map((c) => ({ c, s: fuzzy(term, `${c.category ? c.category + ': ' : ''}${c.label}`) }))
        .filter((x) => x.s >= 0)
        .sort((a, b) => b.s - a.s)
        .map(({ c }) => ({ key: c.id, label: c.label, detail: c.category, keys: c.keys, icon: null as React.ReactNode, run: () => ide.exec(c.id) }));
    }
    if (cur === 'line') {
      const n = parseInt(term, 10);
      return [{ key: 'line', label: Number.isFinite(n) ? `Vai alla riga ${n}` : 'Scrivi un numero di riga', detail: '', keys: undefined, icon: null as React.ReactNode,
        run: () => { const a = ide.ws.getState().active; if (a && Number.isFinite(n)) ide.ws.open(a, { line: n }); } }];
    }
    const recent = [...tabs].reverse();
    return paths
      .map((p) => ({ p, s: fuzzy(term, p) + (term ? fuzzy(term, p.split('/').pop()!) : 0) + (recent.includes(p) ? (term ? 50 : 1000 - recent.indexOf(p)) : 0) }))
      .filter((x) => x.s >= 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, 50)
      .map(({ p }) => ({ key: p, label: p.split('/').pop()!, detail: p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '', keys: tabs.includes(p) ? 'aperto' : undefined, icon: <FileIcon path={p} /> as React.ReactNode, run: () => ide.ws.open(p) }));
  }, [cur, term, ide, paths, tabs]);

  useEffect(() => setSel(0), [q]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-i="${sel}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [sel]);

  const choose = (i: number) => {
    const it = items[i];
    if (!it) return;
    onClose();
    // dopo la chiusura, per restituire il focus all'editor
    setTimeout(it.run, 0);
  };

  return (
    <div className="fixed inset-0 z-[60] flex justify-center bg-black/20 pt-[10vh]" onMouseDown={onClose}>
      <div className="animate-fade-in h-fit w-[min(640px,92vw)] overflow-hidden rounded-xl border border-ide-border bg-ide-raised shadow-2xl" onMouseDown={(e) => e.stopPropagation()}>
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Cerca file e comandi"
          placeholder={cur === 'files' ? 'Cerca file per nome (scrivi > per i comandi, : per una riga)' : ''}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, items.length - 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
            else if (e.key === 'Enter') { e.preventDefault(); choose(sel); }
            else if (e.key === 'Escape') { e.preventDefault(); onClose(); }
          }}
          className="w-full border-b border-ide-border bg-ide-input px-4 py-3 text-sm text-ide-fg outline-none placeholder:text-ide-dim"
        />
        <div ref={listRef} role="listbox" className="max-h-[50vh] overflow-auto py-1">
          {items.map((it, i) => (
            <div
              key={it.key}
              data-i={i}
              role="option"
              aria-selected={i === sel}
              onMouseMove={() => setSel(i)}
              onClick={() => choose(i)}
              className={`flex cursor-pointer items-center gap-2.5 px-4 py-1.5 text-[13px] ${i === sel ? 'bg-ide-accent text-ide-accent-fg' : ''}`}
            >
              {it.icon}
              {cur === 'commands' && it.detail && <span className={i === sel ? 'opacity-80' : 'text-ide-dim'}>{it.detail}:</span>}
              <span className="truncate">{it.label}</span>
              {cur === 'files' && it.detail && <span className={`truncate text-xs ${i === sel ? 'opacity-80' : 'text-ide-dim'}`}>{it.detail}</span>}
              <span className="ml-auto shrink-0">{it.keys && (cur === 'commands' ? <Kbd>{it.keys}</Kbd> : <span className="text-[11px] opacity-60">{it.keys}</span>)}</span>
              {i === sel && <CornerDownLeft className="size-3.5 shrink-0 opacity-70" />}
            </div>
          ))}
          {!items.length && <div className="px-4 py-3 text-sm text-ide-dim">Nessun risultato</div>}
        </div>
      </div>
    </div>
  );
}
