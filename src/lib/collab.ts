import * as Y from 'yjs';
import * as awarenessProtocol from 'y-protocols/awareness';
import { WebsocketProvider } from 'y-websocket';
import { relayUrl } from './aula';
import { FirebaseYProvider } from './cloudProvider';

export interface ChatMessage { id: string; userId: string; name: string; color: string; text: string; at: string }
export interface WsFile { path: string; content: string }

export const toB64 = (u: Uint8Array) => {
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};
export const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export const PEER_COLORS = ['#f97316', '#22c55e', '#06b6d4', '#a855f7', '#ec4899', '#eab308', '#3b82f6', '#ef4444'];

export interface PeerInfo {
  clientId: number;
  userId: string;
  name: string;
  color: string;
  file?: string;
  line?: number;
}

export type Transport = 'tabs' | 'relay' | 'cloud';

/**
 * Documento condiviso di un progetto:
 *  - files: Y.Map<path, Y.Text>
 *  - chat:  Y.Array<ChatMessage>
 * Sincronizzato tra le schede dello stesso browser (BroadcastChannel) e,
 * se configurato, tra dispositivi tramite un relay y-websocket (nessun database).
 */
export class CollabSession {
  readonly doc = new Y.Doc();
  readonly awareness = new awarenessProtocol.Awareness(this.doc);
  readonly files = this.doc.getMap<Y.Text>('files');
  readonly chat = this.doc.getArray<ChatMessage>('chat');
  /** cartelle vuote */
  readonly dirs = this.doc.getMap<boolean>('dirs');
  /** nome, linguaggio, file principale */
  readonly meta = this.doc.getMap<string>('meta');
  connected = false;
  readonly transports: Transport[] = [];
  private bc: BroadcastChannel | null = null;
  private ws: WebsocketProvider | null = null;
  private cloud: FirebaseYProvider | null = null;
  private cloudChat: ChatMessage[] = [];
  private chatCbs = new Set<() => void>();
  private room: string;

  private user: { id: string; name: string; color: string };

  constructor(room: string, user: { id: string; name: string }) {
    this.room = room;
    const color = PEER_COLORS[this.doc.clientID % PEER_COLORS.length];
    this.user = { id: user.id, name: user.name, color };
    this.awareness.setLocalStateField('user', this.user);
  }

  get me() {
    return this.user;
  }

  /** Ripristina lo stato salvato o, al primo avvio, crea i file. */
  init(yState: string | undefined, files: WsFile[], dirs: string[] = []) {
    if (yState) {
      Y.applyUpdate(this.doc, fromB64(yState), 'load');
    } else if (files.length) {
      // clientID fisso: due copie con lo stesso contenuto iniziale producono
      // aggiornamenti identici, che Yjs deduplica invece di duplicare il testo.
      const tmp = new Y.Doc();
      tmp.clientID = 0;
      const m = tmp.getMap<Y.Text>('files');
      const d = tmp.getMap<boolean>('dirs');
      tmp.transact(() => {
        files.forEach((f) => m.set(f.path, new Y.Text(f.content)));
        dirs.forEach((p) => d.set(p, true));
      });
      Y.applyUpdate(this.doc, Y.encodeStateAsUpdate(tmp), 'load');
    }
  }

  /** true se la sessione passa per il database in tempo reale (lezioni di classe) */
  get isCloud() {
    return Boolean(this.cloud);
  }

  connect(room?: string, cloud?: { isTeacher: boolean; onError?: (msg: string) => void }) {
    if (this.connected) return;
    this.connected = true;
    if (room) this.room = room;
    if (!this.awareness.getLocalState()) this.awareness.setLocalState({ user: this.user });
    if (cloud) {
      this.cloudChat = [];
      this.cloud = new FirebaseYProvider(this.room, this.doc, this.awareness, {
        isTeacher: cloud.isTeacher,
        onChat: (m) => {
          this.cloudChat = [...this.cloudChat, m].slice(-300);
          this.chatCbs.forEach((cb) => cb());
        },
      });
      if (cloud.onError) this.cloud.onError(cloud.onError);
      void this.cloud.start();
      this.transports.push('cloud');
      return;
    }
    // 1) schede dello stesso browser
    if ('BroadcastChannel' in window) {
      const bc = new BroadcastChannel(`codium-collab:${this.room}`);
      this.bc = bc;
      // Protocollo a due passi (come y-protocols/sync): chi entra invia il proprio state vector,
      // chi risponde manda ciò che manca e a sua volta chiede ciò che manca a lui.
      bc.onmessage = (e) => {
        const m = e.data as { t: string; u?: Uint8Array; to?: number; from?: number; sv?: Uint8Array; last?: boolean };
        const me = this.doc.clientID;
        if (m.t === 'y') Y.applyUpdate(this.doc, m.u!, this);
        else if (m.t === 'aw') awarenessProtocol.applyAwarenessUpdate(this.awareness, m.u!, this);
        else if (m.t === 'req') {
          bc.postMessage({ t: 'res', to: m.from, from: me, u: Y.encodeStateAsUpdate(this.doc, m.sv), sv: Y.encodeStateVector(this.doc) });
          bc.postMessage({ t: 'aw', u: awarenessProtocol.encodeAwarenessUpdate(this.awareness, [...this.awareness.getStates().keys()]) });
        } else if (m.t === 'res' && m.to === me) {
          Y.applyUpdate(this.doc, m.u!, this);
          if (!m.last && m.sv) bc.postMessage({ t: 'res', to: m.from, from: me, u: Y.encodeStateAsUpdate(this.doc, m.sv), last: true });
        }
      };
      this.doc.on('update', this.onUpdate);
      this.awareness.on('update', this.onAwareness);
      bc.postMessage({ t: 'req', from: this.doc.clientID, sv: Y.encodeStateVector(this.doc) });
      this.onAwareness({ added: [this.doc.clientID], updated: [], removed: [] }, null);
      this.transports.push('tabs');
    }
    // 2) dispositivi diversi tramite relay
    const relay = relayUrl();
    if (relay) {
      try {
        this.ws = new WebsocketProvider(relay, `codium-${this.room}`, this.doc, { awareness: this.awareness });
        this.transports.push('relay');
      } catch {
        this.ws = null;
      }
    }
  }

  /** Chiude i collegamenti (il documento resta utilizzabile in locale). */
  disconnect() {
    if (!this.connected) return;
    this.connected = false;
    awarenessProtocol.removeAwarenessStates(this.awareness, [this.doc.clientID], 'local');
    this.doc.off('update', this.onUpdate);
    this.awareness.off('update', this.onAwareness);
    this.bc?.close();
    this.bc = null;
    this.ws?.destroy();
    this.ws = null;
    this.cloud?.destroy();
    this.cloud = null;
    this.transports.length = 0;
  }

  get hasRelay() {
    return Boolean(this.ws || this.cloud);
  }

  get relayConnected() {
    return this.cloud ? this.cloud.connected : Boolean(this.ws?.wsconnected);
  }

  onRelayStatus(cb: (connected: boolean) => void) {
    if (this.cloud) {
      const off = this.cloud.onStatus(cb);
      return () => void off();
    }
    if (!this.ws) return () => {};
    const h = ({ status }: { status: string }) => cb(status === 'connected');
    this.ws.on('status', h);
    return () => this.ws?.off('status', h);
  }

  private onUpdate = (u: Uint8Array, origin: unknown) => {
    if (origin !== this) this.bc?.postMessage({ t: 'y', u });
  };

  private onAwareness = ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }, origin: unknown) => {
    if (origin === this) return;
    this.bc?.postMessage({ t: 'aw', u: awarenessProtocol.encodeAwarenessUpdate(this.awareness, added.concat(updated, removed)) });
  };

  text(path: string): Y.Text | undefined {
    return this.files.get(path);
  }

  paths(): string[] {
    return [...this.files.keys()].sort();
  }

  snapshot(): { files: WsFile[]; dirs: string[]; yState: string } {
    return {
      files: this.paths().map((p) => ({ path: p, content: this.files.get(p)!.toString() })),
      dirs: [...this.dirs.keys()].sort(),
      yState: toB64(Y.encodeStateAsUpdate(this.doc)),
    };
  }

  addFile(path: string, content = '') {
    this.doc.transact(() => this.files.set(path, new Y.Text(content)));
  }

  addDir(path: string) {
    this.dirs.set(path, true);
  }

  /** Rinomina un file o una cartella (con tutto il contenuto). */
  renamePath(from: string, to: string) {
    this.doc.transact(() => {
      for (const p of [...this.files.keys()]) {
        if (p === from || p.startsWith(from + '/')) {
          const t = this.files.get(p)!;
          this.files.set(to + p.slice(from.length), new Y.Text(t.toString()));
          this.files.delete(p);
        }
      }
      for (const p of [...this.dirs.keys()]) {
        if (p === from || p.startsWith(from + '/')) {
          this.dirs.delete(p);
          this.dirs.set(to + p.slice(from.length), true);
        }
      }
    });
  }

  deletePath(path: string) {
    this.doc.transact(() => {
      for (const p of [...this.files.keys()]) if (p === path || p.startsWith(path + '/')) this.files.delete(p);
      for (const p of [...this.dirs.keys()]) if (p === path || p.startsWith(path + '/')) this.dirs.delete(p);
    });
  }

  renameFile(from: string, to: string) {
    const t = this.files.get(from);
    if (!t) return;
    this.doc.transact(() => {
      this.files.set(to, new Y.Text(t.toString()));
      this.files.delete(from);
    });
  }

  deleteFile(path: string) {
    this.files.delete(path);
  }

  chatMessages(): ChatMessage[] {
    return this.cloud || this.cloudChat.length ? this.cloudChat : this.chat.toArray();
  }

  onChatChange(cb: () => void) {
    this.chatCbs.add(cb);
    this.chat.observe(cb);
    return () => {
      this.chatCbs.delete(cb);
      this.chat.unobserve(cb);
    };
  }

  sendChat(msg: ChatMessage) {
    if (this.cloud) return this.cloud.sendChat(msg);
    this.chat.push([msg]);
    if (this.chat.length > 300) this.chat.delete(0, this.chat.length - 300);
  }

  setUser(name: string) {
    this.user = { ...this.user, name };
    if (this.awareness.getLocalState()) this.awareness.setLocalStateField('user', this.user);
  }

  setLocalField(key: string, value: unknown) {
    if (this.awareness.getLocalState()) this.awareness.setLocalStateField(key, value);
  }

  setActiveFile(path: string | undefined) {
    this.setLocalField('file', path);
  }

  peers(): PeerInfo[] {
    const out: PeerInfo[] = [];
    this.awareness.getStates().forEach((s, clientId) => {
      const st = s as { user?: { id: string; name: string; color: string }; file?: string; line?: number };
      if (st.user) out.push({ clientId, userId: st.user.id, name: st.user.name, color: st.user.color, file: st.file, line: st.line });
    });
    return out;
  }

  destroy() {
    awarenessProtocol.removeAwarenessStates(this.awareness, [this.doc.clientID], 'local');
    this.doc.off('update', this.onUpdate);
    this.awareness.off('update', this.onAwareness);
    this.bc?.close();
    this.ws?.destroy();
    this.cloud?.destroy();
    this.awareness.destroy();
    this.doc.destroy();
  }
}
