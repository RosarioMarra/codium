import * as Y from 'yjs';
import * as awarenessProtocol from 'y-protocols/awareness';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from './supabase';

const toB64 = (u: Uint8Array) => {
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export const PEER_COLORS = ['#f97316', '#22c55e', '#06b6d4', '#a855f7', '#ec4899', '#eab308', '#3b82f6', '#ef4444'];

export interface PeerInfo {
  clientId: number;
  userId: string;
  name: string;
  color: string;
  file?: string;
}

/**
 * Sincronizza un Y.Doc tra i membri di un workspace usando un canale
 * Realtime privato (broadcast) di Supabase. Ogni file è un Y.Text con chiave = path.
 */
export class SupabaseYjsProvider {
  readonly doc = new Y.Doc();
  readonly awareness = new awarenessProtocol.Awareness(this.doc);
  private channel: RealtimeChannel | null = null;
  private synced = false;
  private syncWaiters: ((hadPeers: boolean) => void)[] = [];
  private destroyed = false;
  private readonly workspaceId: string;

  constructor(workspaceId: string, user: { id: string; name: string }) {
    this.workspaceId = workspaceId;
    const color = PEER_COLORS[this.doc.clientID % PEER_COLORS.length];
    this.awareness.setLocalStateField('user', { id: user.id, name: user.name, color });
    this.doc.on('update', this.onDocUpdate);
    this.awareness.on('update', this.onAwarenessUpdate);
  }

  private send(event: string, payload: Record<string, unknown>) {
    if (!this.channel) return;
    void this.channel.send({ type: 'broadcast', event, payload });
  }

  private onDocUpdate = (update: Uint8Array, origin: unknown) => {
    if (origin === this) return; // arrivato dalla rete
    this.send('yjs', { u: toB64(update) });
  };

  private onAwarenessUpdate = (
    { added, updated, removed }: { added: number[]; updated: number[]; removed: number[] },
    origin: unknown,
  ) => {
    if (origin === this) return;
    const changed = added.concat(updated, removed);
    this.send('aw', { u: toB64(awarenessProtocol.encodeAwarenessUpdate(this.awareness, changed)) });
  };

  /** Si connette e attende una risposta di sync dai peer (true se ce n'erano). */
  async connect(): Promise<boolean> {
    await supabase.realtime.setAuth();
    const ch = supabase.channel(`ws:${this.workspaceId}`, {
      config: { private: true, broadcast: { self: false, ack: false } },
    });
    this.channel = ch;

    ch.on('broadcast', { event: 'yjs' }, ({ payload }) => {
      Y.applyUpdate(this.doc, fromB64(payload.u), this);
    });
    ch.on('broadcast', { event: 'aw' }, ({ payload }) => {
      awarenessProtocol.applyAwarenessUpdate(this.awareness, fromB64(payload.u), this);
    });
    ch.on('broadcast', { event: 'sync-req' }, ({ payload }) => {
      // Rispondiamo con lo stato mancante al nuovo arrivato
      const sv = payload.sv ? fromB64(payload.sv) : undefined;
      this.send('sync-res', { to: payload.from, u: toB64(Y.encodeStateAsUpdate(this.doc, sv)) });
      this.send('aw', {
        u: toB64(awarenessProtocol.encodeAwarenessUpdate(this.awareness, Array.from(this.awareness.getStates().keys()))),
      });
    });
    ch.on('broadcast', { event: 'sync-res' }, ({ payload }) => {
      if (payload.to !== this.doc.clientID) return;
      Y.applyUpdate(this.doc, fromB64(payload.u), this);
      this.markSynced(true);
    });

    await new Promise<void>((resolve, reject) => {
      ch.subscribe((status, err) => {
        if (status === 'SUBSCRIBED') resolve();
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') reject(err ?? new Error(status));
      });
    });

    this.send('sync-req', { from: this.doc.clientID, sv: toB64(Y.encodeStateVector(this.doc)) });
    this.onAwarenessUpdate({ added: [this.doc.clientID], updated: [], removed: [] }, null);
    return new Promise((resolve) => {
      this.syncWaiters.push(resolve);
      setTimeout(() => this.markSynced(false), 1200);
    });
  }

  private markSynced(hadPeers: boolean) {
    if (this.synced) return;
    this.synced = true;
    this.syncWaiters.forEach((w) => w(hadPeers));
    this.syncWaiters = [];
  }

  /**
   * Inizializza i file dal database usando un clientID fisso: se due utenti
   * entrano contemporaneamente producono aggiornamenti identici che Yjs deduplica.
   */
  seed(files: { path: string; content: string }[]) {
    const tmp = new Y.Doc();
    tmp.clientID = 0;
    tmp.transact(() => {
      for (const f of files) tmp.getText(f.path).insert(0, f.content);
    });
    Y.applyUpdate(this.doc, Y.encodeStateAsUpdate(tmp), 'seed');
  }

  text(path: string): Y.Text {
    return this.doc.getText(path);
  }

  setActiveFile(path: string | undefined) {
    this.awareness.setLocalStateField('file', path);
  }

  peers(): PeerInfo[] {
    const out: PeerInfo[] = [];
    this.awareness.getStates().forEach((s, clientId) => {
      const u = (s as { user?: { id: string; name: string; color: string }; file?: string }).user;
      if (u) out.push({ clientId, userId: u.id, name: u.name, color: u.color, file: (s as { file?: string }).file });
    });
    return out;
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    awarenessProtocol.removeAwarenessStates(this.awareness, [this.doc.clientID], 'local');
    this.doc.off('update', this.onDocUpdate);
    this.awareness.off('update', this.onAwarenessUpdate);
    if (this.channel) void supabase.removeChannel(this.channel);
    this.awareness.destroy();
    this.doc.destroy();
  }
}
