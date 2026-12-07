// Buffer del terminale: segmenti di testo e tabelle, aggiornato a ogni frame.
import { useSyncExternalStore } from 'react';

export type Chunk =
  | { k: 'out' | 'err' | 'sys' | 'cmd' | 'in' | 'ok'; s: string }
  | { k: 'table'; columns: string[]; rows: unknown[][] };

const MAX_CHUNKS = 4000;
const MAX_TEXT = 400_000;

export class TerminalBuffer {
  chunks: Chunk[] = [];
  private pending: Chunk[] = [];
  private raf = 0;
  private ls = new Set<() => void>();
  private snap: Chunk[] = [];

  subscribe = (l: () => void) => {
    this.ls.add(l);
    return () => this.ls.delete(l);
  };
  get = () => this.snap;

  private flush = () => {
    this.raf = 0;
    for (const c of this.pending) {
      const last = this.chunks[this.chunks.length - 1];
      if (c.k !== 'table' && last && last.k === c.k && last.k !== 'cmd' && 's' in last) {
        this.chunks[this.chunks.length - 1] = { k: last.k, s: last.s + c.s };
      } else this.chunks.push(c);
    }
    this.pending = [];
    // limiti per non bloccare il browser con output enormi
    if (this.chunks.length > MAX_CHUNKS) this.chunks.splice(0, this.chunks.length - MAX_CHUNKS);
    let total = 0;
    for (let i = this.chunks.length - 1; i >= 0; i--) {
      const c = this.chunks[i];
      total += 's' in c ? c.s.length : 200;
      if (total > MAX_TEXT) {
        this.chunks.splice(0, i + 1, { k: 'sys', s: '… output precedente troncato …\n' });
        break;
      }
    }
    this.snap = [...this.chunks];
    this.ls.forEach((l) => l());
  };

  push(c: Chunk) {
    this.pending.push(c);
    if (!this.raf) this.raf = requestAnimationFrame(this.flush);
  }

  write(k: 'out' | 'err' | 'sys' | 'cmd' | 'in' | 'ok', s: string) {
    if (s) this.push({ k, s });
  }

  clear() {
    this.chunks = [];
    this.pending = [];
    this.snap = [];
    this.ls.forEach((l) => l());
  }

  text() {
    return this.chunks.map((c) => ('s' in c ? c.s : [c.columns.join('\t'), ...c.rows.map((r) => r.join('\t'))].join('\n') + '\n')).join('');
  }
}

export function useTerminal(t: TerminalBuffer) {
  return useSyncExternalStore(t.subscribe, t.get);
}
