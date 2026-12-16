import * as Y from 'yjs';
import * as awarenessProtocol from 'y-protocols/awareness';
import {
  ref, onChildAdded, onChildChanged, onChildRemoved, onValue, push, set, update, onDisconnect, get,
  type Unsubscribe, type DatabaseReference,
} from 'firebase/database';
import { auth, rtdb } from './firebase';
import { fromB64, toB64, type ChatMessage } from './collab';

/**
 * Sincronizza un documento Yjs attraverso Firebase Realtime Database.
 *   rooms/<id>/state      stato compatto (scritto dal docente)
 *   rooms/<id>/updates    aggiornamenti incrementali
 *   rooms/<id>/aw         presenza e cursori (awareness)
 *   rooms/<id>/chat       messaggi
 * Le regole del database decidono chi può scrivere (solo il docente in "solo visione").
 */
export class FirebaseYProvider {
  private offs: Unsubscribe[] = [];
  private pending: Uint8Array[] = [];
  private flushTimer = 0;
  private awTimer = 0;
  private seen = new Set<string>();
  private compacting = false;
  private awRef: DatabaseReference;
  connected = false;
  synced = false;
  private statusCbs = new Set<(ok: boolean) => void>();
  private errorCbs = new Set<(msg: string) => void>();
  private chatIds = new Set<string>();

  constructor(
    private room: string,
    private doc: Y.Doc,
    private awareness: awarenessProtocol.Awareness,
    private opts: { isTeacher: boolean; onChat: (m: ChatMessage) => void },
  ) {
    this.awRef = ref(rtdb, `rooms/${room}/aw/${doc.clientID}`);
  }

  private get base() {
    return `rooms/${this.room}`;
  }

  private get uid() {
    return auth.currentUser?.uid ?? '';
  }

  async start() {
    // stato iniziale
    try {
      const s = await get(ref(rtdb, `${this.base}/state`));
      if (s.exists()) Y.applyUpdate(this.doc, fromB64(s.val() as string), this);
    } catch (e) {
      this.error(e);
    }
    this.offs.push(
      onValue(ref(rtdb, `${this.base}/state`), (s) => s.exists() && Y.applyUpdate(this.doc, fromB64(s.val() as string), this), (e) => this.error(e)),
      onChildAdded(ref(rtdb, `${this.base}/updates`), (s) => {
        this.seen.add(s.key!);
        const v = s.val() as { u: string; c?: number };
        if (v.c !== this.doc.clientID) Y.applyUpdate(this.doc, fromB64(v.u), this);
        if (this.opts.isTeacher && this.seen.size > 250) this.compact();
      }, (e) => this.error(e)),
      onChildRemoved(ref(rtdb, `${this.base}/updates`), (s) => this.seen.delete(s.key!)),
      onChildAdded(ref(rtdb, `${this.base}/aw`), (s) => this.applyAw(s.key!, s.val()), () => {}),
      onChildChanged(ref(rtdb, `${this.base}/aw`), (s) => this.applyAw(s.key!, s.val())),
      onChildRemoved(ref(rtdb, `${this.base}/aw`), (s) => {
        const id = Number(s.key);
        if (id !== this.doc.clientID) awarenessProtocol.removeAwarenessStates(this.awareness, [id], this);
      }),
      onChildAdded(ref(rtdb, `${this.base}/chat`), (s) => {
        const m = s.val() as ChatMessage & { by: string };
        if (this.chatIds.has(m.id)) return;
        this.chatIds.add(m.id);
        this.opts.onChat(m);
      }, () => {}),
      onValue(ref(rtdb, '.info/connected'), (s) => {
        this.connected = Boolean(s.val());
        this.statusCbs.forEach((cb) => cb(this.connected));
        if (this.connected) {
          void onDisconnect(this.awRef).remove();
          this.sendAwareness();
        }
      }),
    );
    this.doc.on('update', this.onUpdate);
    this.awareness.on('update', this.onAwareness);
    this.synced = true;
    // il docente pubblica subito lo stato completo del progetto
    if (this.opts.isTeacher) await this.compact(true);
  }

  onStatus(cb: (ok: boolean) => void) {
    this.statusCbs.add(cb);
    return () => this.statusCbs.delete(cb);
  }

  onError(cb: (msg: string) => void) {
    this.errorCbs.add(cb);
    return () => this.errorCbs.delete(cb);
  }

  private error(e: unknown) {
    const msg = (e as Error).message ?? String(e);
    this.errorCbs.forEach((cb) => cb(msg));
  }

  private applyAw(key: string, v: { u: string } | null) {
    if (!v || Number(key) === this.doc.clientID) return;
    try {
      awarenessProtocol.applyAwarenessUpdate(this.awareness, fromB64(v.u), this);
    } catch { /* ignora */ }
  }

  private onUpdate = (u: Uint8Array, origin: unknown) => {
    if (origin === this) return;
    this.pending.push(u);
    if (!this.flushTimer) this.flushTimer = window.setTimeout(this.flush, 120);
  };

  private flush = () => {
    this.flushTimer = 0;
    if (!this.pending.length) return;
    const u = Y.mergeUpdates(this.pending);
    this.pending = [];
    push(ref(rtdb, `${this.base}/updates`), { u: toB64(u), by: this.uid, c: this.doc.clientID }).catch((e) => this.error(e));
  };

  private onAwareness = ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }) => {
    if (![...added, ...updated, ...removed].includes(this.doc.clientID)) return;
    if (this.awTimer) return;
    this.awTimer = window.setTimeout(() => {
      this.awTimer = 0;
      this.sendAwareness();
    }, 100);
  };

  private sendAwareness() {
    if (!this.awareness.getLocalState()) return;
    const u = awarenessProtocol.encodeAwarenessUpdate(this.awareness, [this.doc.clientID]);
    set(this.awRef, { u: toB64(u), by: this.uid }).catch(() => {});
  }

  /** Il docente compatta: scrive lo stato completo e rimuove gli aggiornamenti già inclusi. */
  async compact(force = false) {
    if (!this.opts.isTeacher || this.compacting || (!force && this.seen.size <= 250)) return;
    this.compacting = true;
    try {
      const patch: Record<string, unknown> = { state: toB64(Y.encodeStateAsUpdate(this.doc)) };
      for (const k of this.seen) patch[`updates/${k}`] = null;
      await update(ref(rtdb, this.base), patch);
    } catch (e) {
      this.error(e);
    } finally {
      this.compacting = false;
    }
  }

  sendChat(m: ChatMessage) {
    this.chatIds.add(m.id);
    this.opts.onChat(m);
    push(ref(rtdb, `${this.base}/chat`), { ...m, by: this.uid }).catch((e) => this.error(e));
  }

  destroy() {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flush();
    }
    clearTimeout(this.awTimer);
    this.offs.forEach((o) => o());
    this.offs = [];
    this.doc.off('update', this.onUpdate);
    this.awareness.off('update', this.onAwareness);
    set(this.awRef, null).catch(() => {});
    if (this.opts.isTeacher) void this.compact(true);
  }
}

/** Osserva i metadati della stanza (modalità e stato) scritti dal docente. */
export function watchRoomMeta(room: string, cb: (m: { mode: 'view' | 'edit'; active: boolean } | null) => void, onErr?: (e: Error) => void) {
  return onValue(ref(rtdb, `rooms/${room}/meta`), (s) => {
    const v = s.val() as { mode?: 'view' | 'edit'; active?: boolean } | null;
    cb(v ? { mode: v.mode ?? 'view', active: v.active !== false } : null);
  }, (e) => onErr?.(e));
}
