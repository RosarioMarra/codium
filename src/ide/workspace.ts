// Modello del progetto aperto: file condivisi (Yjs), modelli Monaco, schede,
// salvataggio (browser o cartella del computer) e sessione live.
import * as Y from 'yjs';
import { MonacoBinding } from 'y-monaco';
import { monaco } from '../lib/monaco';
import { CollabSession, type ChatMessage, type PeerInfo } from '../lib/collab';
import { getMeta, saveProject, updateMeta, uid, type LessonLink, type ProjectData, type ProjectMeta } from '../lib/projects';
import { watchRoomMeta } from '../lib/cloudProvider';
import { endLesson, setLessonMode, syncLessonMembers } from '../lib/school';
import { getSettings, displayName } from '../lib/settings';
import { monacoLanguageFor, isRunnable, runKindFor } from '../lib/languages';
import { hasPermission, loadHandle, makeDir, readFolder, removePath, writeFile } from '../lib/localfs';
import type { TemplateFile } from '../lib/templates';
import { toast } from '../lib/toast';

export type DiskStatus = 'none' | 'ok' | 'needs-permission' | 'unavailable';

export interface WsState {
  paths: string[];
  dirs: string[];
  tabs: string[];
  active: string | null;
  /** scheda in anteprima (corsivo), sostituita dalla prossima apertura */
  previewTab: string | null;
  dirty: Set<string>;
  entry: string | null;
  live: boolean;
  /** codice della sessione (stanza) */
  room: string | null;
  /** lezione: 'view' = gli ospiti guardano, 'edit' = tutti scrivono */
  mode: 'view' | 'edit';
  canEdit: boolean;
  follow: boolean;
  hostName: string | null;
  hostId: number | null;
  ended: boolean;
  relay: 'none' | 'connecting' | 'connected' | 'disconnected';
  /** lezione di classe online (Firebase) */
  lesson: LessonLink | null;
  peers: PeerInfo[];
  chat: ChatMessage[];
  disk: DiskStatus;
  name: string;
  language: string;
  savedAt: number;
}

const uriFor = (wsId: string, path: string) => monaco.Uri.from({ scheme: 'file', path: `/${wsId}/${path}` });

export class Workspace {
  readonly id: string;
  readonly session: CollabSession;
  readonly isGuest: boolean;
  private offRelay: () => void = () => {};
  private offCloud: () => void = () => {};
  private models = new Map<string, monaco.editor.ITextModel>();
  private bindings = new Map<string, MonacoBinding>();
  private viewStates = new Map<string, monaco.editor.ICodeEditorViewState | null>();
  private saved = new Map<string, string>();
  private editor: monaco.editor.IStandaloneCodeEditor | null = null;
  private editors = new Set<monaco.editor.IStandaloneCodeEditor>();
  private handle: FileSystemDirectoryHandle | null = null;
  private persistTimer = 0;
  private dirtyTimer = 0;
  private autoSaveTimer = 0;
  private ls = new Set<() => void>();
  private offChat: () => void = () => {};
  private destroyed = false;
  state: WsState;

  constructor(meta: ProjectMeta, data: ProjectData) {
    this.id = meta.id;
    this.isGuest = Boolean(meta.live);
    const lesson = meta.lesson ?? null;
    const room = lesson && this.isGuest ? lesson.sessionId : this.isGuest ? meta.id.replace(/^live-/, '') : meta.liveRoom ?? null;
    this.session = new CollabSession(room ?? meta.id, { id: uid(), name: displayName() });
    this.session.init(data.yState, data.files, data.dirs);
    const files = this.session.snapshot().files;
    if (meta.kind === 'disk' && data.saved) Object.entries(data.saved).forEach(([p, c]) => this.saved.set(p, c));
    else files.forEach((f) => this.saved.set(f.path, f.content));
    const paths = this.session.paths();
    const tabs = (data.openTabs ?? []).filter((t) => paths.includes(t));
    const active = data.active && paths.includes(data.active) ? data.active : tabs[0] ?? null;
    this.state = {
      paths, dirs: [...this.session.dirs.keys()].sort(), tabs, active, previewTab: null, dirty: new Set(),
      entry: data.entry ?? null, live: false, room, mode: this.isGuest && !lesson ? 'edit' : 'view', canEdit: !(this.isGuest && lesson), follow: true, hostName: null, hostId: null, ended: false, relay: 'none', lesson: this.isGuest ? lesson : null, peers: [], chat: this.session.chat.toArray(),
      disk: meta.kind === 'disk' ? 'unavailable' : 'none', name: meta.name, language: meta.language, savedAt: Date.now(),
    };
    paths.forEach((p) => this.ensureModel(p));
    this.session.files.observe(this.onFilesChanged);
    this.session.dirs.observe(this.onDirsChanged);
    this.offChat = this.session.onChatChange(this.onChat);
    this.session.meta.observe(this.onMeta);
    this.session.doc.on('update', this.onDocUpdate);
    this.session.awareness.on('change', this.onAwareness);
    this.recomputeDirty();
    if (meta.kind === 'disk') void this.initDisk();
    if (this.isGuest) this.startLive();
  }

  // ---------- stato per React ----------
  subscribe = (l: () => void) => {
    this.ls.add(l);
    return () => this.ls.delete(l);
  };
  getState = () => this.state;
  private set(patch: Partial<WsState>) {
    this.state = { ...this.state, ...patch };
    this.ls.forEach((l) => l());
  }

  // ---------- editor ----------
  attachEditor(editor: monaco.editor.IStandaloneCodeEditor) {
    this.editor = editor;
    this.editors.add(editor);
    for (const p of this.state.paths) this.ensureBinding(p);
    this.showActive();
  }

  detachEditor() {
    if (this.editor && this.state.active) this.viewStates.set(this.state.active, this.editor.saveViewState());
    this.bindings.forEach((b) => b.destroy());
    this.bindings.clear();
    this.editors.clear();
    this.editor = null;
  }

  getModel(path: string) {
    return this.models.get(path);
  }

  private ensureModel(path: string) {
    let m = this.models.get(path);
    if (m && !m.isDisposed()) return m;
    const uri = uriFor(this.id, path);
    monaco.editor.getModel(uri)?.dispose();
    m = monaco.editor.createModel(this.session.text(path)?.toString() ?? '', monacoLanguageFor(path), uri);
    m.updateOptions({ tabSize: getSettings().tabSize, insertSpaces: true });
    this.models.set(path, m);
    if (this.editor) this.ensureBinding(path);
    return m;
  }

  private ensureBinding(path: string) {
    if (this.bindings.has(path)) return;
    const t = this.session.text(path);
    const m = this.models.get(path);
    if (!t || !m) return;
    this.bindings.set(path, new MonacoBinding(t, m, this.editors, this.session.awareness));
  }

  private disposeModel(path: string) {
    this.bindings.get(path)?.destroy();
    this.bindings.delete(path);
    this.models.get(path)?.dispose();
    this.models.delete(path);
    this.viewStates.delete(path);
  }

  private showActive() {
    const ed = this.editor;
    if (!ed) return;
    const p = this.state.active;
    const m = p ? this.models.get(p) : null;
    if (ed.getModel() !== (m ?? null)) {
      ed.setModel(m ?? null);
      if (p) {
        const vs = this.viewStates.get(p);
        if (vs) ed.restoreViewState(vs);
      }
    }
    // fuori dal ciclo di eventi di Monaco (evita decorazioni ricorsive di y-monaco)
    setTimeout(() => !this.destroyed && this.session.setActiveFile(p ?? undefined), 0);
  }

  // ---------- schede ----------
  open(path: string, opts: { line?: number; column?: number; endLine?: number; endColumn?: number; preview?: boolean; focus?: boolean; follow?: boolean } = {}) {
    if (!this.state.paths.includes(path)) return;
    // lo studente apre un altro file: smette di seguire il docente
    if (!opts.follow && this.isGuest && this.state.live && this.state.follow && path !== this.state.active) {
      this.set({ follow: false });
      toast('Non stai più seguendo il docente (riattivalo dal pannello Lezione)');
    }
    if (this.editor && this.state.active) this.viewStates.set(this.state.active, this.editor.saveViewState());
    let tabs = this.state.tabs;
    let previewTab = this.state.previewTab;
    if (!tabs.includes(path)) {
      if (opts.preview && previewTab && tabs.includes(previewTab) && !this.state.dirty.has(previewTab)) {
        tabs = tabs.map((t) => (t === previewTab ? path : t));
      } else {
        const i = this.state.active ? tabs.indexOf(this.state.active) : -1;
        tabs = [...tabs.slice(0, i + 1), path, ...tabs.slice(i + 1)];
      }
      previewTab = opts.preview ? path : null;
    } else if (!opts.preview && previewTab === path) previewTab = null;
    this.set({ tabs, active: path, previewTab });
    this.showActive();
    if (opts.line && this.editor) {
      const r = new monaco.Range(opts.line, opts.column ?? 1, opts.endLine ?? opts.line, opts.endColumn ?? opts.column ?? 1);
      this.editor.setSelection(r);
      this.editor.revealRangeInCenterIfOutsideViewport(r);
    }
    if (opts.focus !== false) this.editor?.focus();
    this.schedulePersist();
  }

  pin(path: string) {
    if (this.state.previewTab === path) this.set({ previewTab: null });
  }

  close(path: string) {
    const tabs = this.state.tabs;
    const i = tabs.indexOf(path);
    if (i < 0) return;
    const next = tabs.filter((t) => t !== path);
    let active = this.state.active;
    if (active === path) active = next[Math.min(i, next.length - 1)] ?? null;
    this.viewStates.delete(path);
    this.set({ tabs: next, active, previewTab: this.state.previewTab === path ? null : this.state.previewTab });
    this.showActive();
    this.schedulePersist();
  }

  closeOthers(path: string) {
    this.set({ tabs: [path], active: path, previewTab: null });
    this.showActive();
  }

  closeAll() {
    this.set({ tabs: [], active: null, previewTab: null });
    this.showActive();
  }

  moveTab(from: string, to: string) {
    const tabs = [...this.state.tabs];
    const i = tabs.indexOf(from);
    const j = tabs.indexOf(to);
    if (i < 0 || j < 0) return;
    tabs.splice(i, 1);
    tabs.splice(j, 0, from);
    this.set({ tabs });
  }

  // ---------- file ----------
  exists(path: string) {
    return this.state.paths.includes(path) || this.state.dirs.includes(path) || this.state.paths.some((p) => p.startsWith(path + '/'));
  }

  createFile(path: string, content = '', open = true) {
    if (!this.guardEdit()) return false;
    path = normalize(path);
    if (!path) return false;
    if (this.exists(path)) {
      toast(`"${path}" esiste già`, 'err');
      return false;
    }
    this.session.addFile(path, content);
    // la cartella non è più vuota
    for (const d of this.state.dirs) if (path.startsWith(d + '/')) this.session.dirs.delete(d);
    if (!this.state.entry && isRunnable(path) && runKindFor(path) !== 'markdown') this.setEntry(path);
    if (this.handle && this.state.disk === 'ok') void writeFile(this.handle, path, content).then(() => this.saved.set(path, content)).then(() => this.recomputeDirty());
    if (open) this.open(path);
    return true;
  }

  createDir(path: string) {
    if (!this.guardEdit()) return false;
    path = normalize(path);
    if (!path) return false;
    if (this.exists(path)) {
      toast(`"${path}" esiste già`, 'err');
      return false;
    }
    this.session.addDir(path);
    if (this.handle && this.state.disk === 'ok') void makeDir(this.handle, path);
    return true;
  }

  async rename(from: string, to: string) {
    if (!this.guardEdit()) return false;
    to = normalize(to);
    if (!to || from === to) return false;
    if (this.exists(to)) {
      toast(`"${to}" esiste già`, 'err');
      return false;
    }
    const moved = this.state.paths.filter((p) => p === from || p.startsWith(from + '/'));
    const map = new Map(moved.map((p) => [p, to + p.slice(from.length)]));
    const wasActive = this.state.active;
    const contents = moved.map((p) => [map.get(p)!, this.session.text(p)!.toString()] as const);
    this.session.renamePath(from, to);
    this.set({
      tabs: this.state.tabs.map((t) => map.get(t) ?? t),
      active: wasActive ? map.get(wasActive) ?? wasActive : null,
      entry: this.state.entry ? map.get(this.state.entry) ?? this.state.entry : null,
    });
    this.showActive();
    if (this.handle && this.state.disk === 'ok') {
      for (const [p, c] of contents) {
        await writeFile(this.handle, p, c);
        this.saved.set(p, c);
      }
      await removePath(this.handle, from);
    }
    this.schedulePersist();
    return true;
  }

  async remove(path: string) {
    if (!this.guardEdit()) return;
    this.session.deletePath(path);
    if (this.handle && this.state.disk === 'ok') await removePath(this.handle, path);
  }

  duplicate(path: string) {
    if (!this.guardEdit()) return;
    const content = this.session.text(path)?.toString() ?? '';
    const dot = path.lastIndexOf('.');
    const slash = path.lastIndexOf('/');
    const base = dot > slash + 1 ? path.slice(0, dot) : path;
    const ext = dot > slash + 1 ? path.slice(dot) : '';
    let n = 1;
    let cand = `${base} copia${ext}`;
    while (this.exists(cand)) cand = `${base} copia ${++n}${ext}`;
    this.createFile(cand, content);
  }

  /** Aggiunge o sovrascrive file (upload, importazione). */
  importFiles(files: TemplateFile[], prefix = '') {
    if (!this.guardEdit()) return;
    this.session.doc.transact(() => {
      for (const f of files) {
        const p = normalize((prefix ? prefix + '/' : '') + f.path);
        const t = this.session.text(p);
        if (t) {
          t.delete(0, t.length);
          t.insert(0, f.content);
        } else this.session.addFile(p, f.content);
      }
    });
    if (this.handle && this.state.disk === 'ok') void this.saveAll();
  }

  setEntry(path: string | null) {
    this.set({ entry: path });
    if (this.state.live) this.session.meta.set('entry', path ?? '');
    this.schedulePersist();
  }

  rename_project(name: string) {
    updateMeta(this.id, { name });
    this.set({ name });
    if (this.state.live) this.session.meta.set('name', name);
  }

  setLanguage(language: string) {
    updateMeta(this.id, { language });
    this.set({ language });
  }

  content(path: string) {
    return this.session.text(path)?.toString() ?? '';
  }

  files(): TemplateFile[] {
    return this.session.snapshot().files;
  }

  /** Sostituisce il contenuto di un file mantenendo l'annullamento nell'editor. */
  replaceContent(path: string, text: string) {
    const m = this.models.get(path);
    if (!m) return;
    if (m.getValue() === text) return;
    const ed = this.editor && this.editor.getModel() === m ? this.editor : null;
    const edits = [{ range: m.getFullModelRange(), text }];
    if (ed) {
      ed.pushUndoStop();
      ed.executeEdits('format', edits);
      ed.pushUndoStop();
    } else m.pushEditOperations([], edits, () => null);
  }

  // ---------- osservatori Yjs ----------
  private onFilesChanged = (e: Y.YMapEvent<Y.Text>) => {
    const paths = this.session.paths();
    e.keysChanged.forEach((k) => {
      if (!this.session.files.has(k)) this.disposeModel(k);
    });
    // un nuovo Y.Text sotto la stessa chiave: ricrea il modello
    e.changes.keys.forEach((ch, k) => {
      if (ch.action === 'update') this.disposeModel(k);
    });
    paths.forEach((p) => this.ensureModel(p));
    const tabs = this.state.tabs.filter((t) => paths.includes(t));
    let active = this.state.active;
    if (active && !paths.includes(active)) active = tabs[tabs.length - 1] ?? null;
    const entry = this.state.entry && paths.includes(this.state.entry) ? this.state.entry : this.state.entry && !paths.length ? null : this.state.entry;
    this.set({ paths, tabs, active, entry });
    this.showActive();
  };

  private onDirsChanged = () => this.set({ dirs: [...this.session.dirs.keys()].sort() });
  private onChat = () => this.set({ chat: this.session.chatMessages() });
  private onMeta = () => {
    const m = this.session.meta;
    if (!this.isGuest) return;
    const patch: Partial<WsState> = {};
    if (m.get('name')) patch.name = m.get('name')!;
    if (m.get('language')) patch.language = m.get('language')!;
    if (m.has('entry')) patch.entry = m.get('entry') || null;
    patch.mode = m.get('mode') === 'view' ? 'view' : 'edit';
    patch.hostName = m.get('hostName') ?? null;
    patch.hostId = m.get('host') ? Number(m.get('host')) : null;
    const ended = m.get('ended') === '1';
    patch.canEdit = ended || patch.mode === 'edit';
    if (this.state.lesson) {
      // nelle lezioni di classe la modalità ufficiale è quella del database
      delete patch.mode;
      delete patch.canEdit;
    }
    if (ended && !this.state.ended && this.state.live) this.endAsGuest(patch);
    this.set(patch);
    updateMeta(this.id, { name: patch.name ?? this.state.name, language: patch.language ?? this.state.language });
  };
  private endAsGuest(patch: Partial<WsState>) {
    {
      patch.ended = true;
      patch.live = false;
      patch.relay = 'none';
      toast('La lezione è terminata: il codice resta nel tuo browser e puoi modificarlo', 'info', 6000);
      patch.canEdit = true;
      this.offCloud();
      setTimeout(() => this.session.disconnect(), 200);
    }
  }
  private onAwareness = () => {
    const peers = this.session.peers();
    this.set({ peers });
    // "segui il docente": stesso file e stessa zona del codice
    if (!this.isGuest || !this.state.follow || !this.state.live) return;
    const host = peers.find((p) => p.clientId === this.state.hostId);
    if (!host?.file || !this.state.paths.includes(host.file)) return;
    if (this.state.active !== host.file) this.open(host.file, { focus: false, follow: true });
    if (host.line && this.editor && this.editor.getModel() === this.models.get(host.file) && !this.editor.hasTextFocus()) {
      this.editor.revealLineInCenterIfOutsideViewport(host.line, monaco.editor.ScrollType.Smooth);
    }
  };

  private onDocUpdate = () => {
    clearTimeout(this.dirtyTimer);
    this.dirtyTimer = window.setTimeout(() => this.recomputeDirty(), 120);
    const s = getSettings();
    if (this.state.disk === 'none') {
      if (s.autoSave || this.isGuest) this.schedulePersist();
    } else {
      this.schedulePersist();
      if (s.autoSave && this.state.disk === 'ok') {
        clearTimeout(this.autoSaveTimer);
        this.autoSaveTimer = window.setTimeout(() => void this.saveAll({ silent: true }), 1000);
      }
    }
  };

  private recomputeDirty() {
    if (this.destroyed) return;
    const dirty = new Set<string>();
    for (const p of this.state.paths) if (this.saved.get(p) !== this.content(p)) dirty.add(p);
    const same = dirty.size === this.state.dirty.size && [...dirty].every((d) => this.state.dirty.has(d));
    if (!same) this.set({ dirty });
  }

  // ---------- salvataggio ----------
  schedulePersist() {
    clearTimeout(this.persistTimer);
    this.persistTimer = window.setTimeout(() => void this.persist(), 400);
  }

  private async persist() {
    const snap = this.session.snapshot();
    const data: ProjectData = {
      files: snap.files, dirs: snap.dirs, yState: snap.yState, entry: this.state.entry,
      openTabs: this.state.tabs, active: this.state.active,
      saved: this.state.disk !== 'none' ? Object.fromEntries(this.saved) : undefined,
    };
    await saveProject(this.id, data);
    if (this.state.disk === 'none') {
      snap.files.forEach((f) => this.saved.set(f.path, f.content));
      [...this.saved.keys()].forEach((k) => !this.state.paths.includes(k) && this.saved.delete(k));
      this.recomputeDirty();
    }
  }

  /** Ctrl+S: salva nel browser o sul disco. */
  async saveAll(opts: { silent?: boolean } = {}) {
    clearTimeout(this.persistTimer);
    if (this.state.disk === 'ok' && this.handle) {
      try {
        for (const p of this.state.paths) {
          const c = this.content(p);
          if (this.saved.get(p) !== c) {
            await writeFile(this.handle, p, c);
            this.saved.set(p, c);
          }
        }
      } catch (ex) {
        toast(`Salvataggio sul disco non riuscito: ${(ex as Error).message}`, 'err');
      }
      await this.persist();
      this.recomputeDirty();
    } else {
      await this.persist();
      if (this.state.disk === 'needs-permission' && !opts.silent) toast('Salvato nel browser. Concedi l’accesso alla cartella per scrivere sul disco.');
    }
    this.set({ savedAt: Date.now() });
  }

  // ---------- cartella del computer ----------
  private async initDisk() {
    const h = await loadHandle(this.id).catch(() => undefined);
    if (!h) return this.set({ disk: 'unavailable' });
    this.handle = h;
    const ok = await hasPermission(h).catch(() => false);
    this.set({ disk: ok ? 'ok' : 'needs-permission' });
  }

  async grantDisk() {
    if (!this.handle) return false;
    const ok = await hasPermission(this.handle, true).catch(() => false);
    this.set({ disk: ok ? 'ok' : 'needs-permission' });
    if (ok) toast('Cartella collegata: i salvataggi vanno sul disco', 'ok');
    return ok;
  }

  get folderName() {
    return this.handle?.name ?? null;
  }

  /** Rilegge la cartella dal disco (modifiche fatte con altri programmi). */
  async reloadFromDisk() {
    if (!this.handle || this.state.disk !== 'ok') return;
    const { files, dirs } = await readFolder(this.handle);
    const incoming = new Map(files.map((f) => [f.path, f.content]));
    this.session.doc.transact(() => {
      for (const p of this.session.paths()) if (!incoming.has(p)) this.session.files.delete(p);
      for (const [p, c] of incoming) {
        const t = this.session.text(p);
        if (!t) this.session.addFile(p, c);
        else if (t.toString() !== c) {
          t.delete(0, t.length);
          t.insert(0, c);
        }
      }
      dirs.forEach((d) => this.session.addDir(d));
    });
    this.saved = new Map(incoming);
    this.recomputeDirty();
    toast('Cartella ricaricata dal disco', 'ok');
  }

  private guardEdit() {
    if (this.state.canEdit) return true;
    toast('Il docente ha attivato la modalità “solo visione”', 'err');
    return false;
  }

  // ---------- live / lezione ----------
  get room() {
    return this.state.room;
  }

  get isHost() {
    return !this.isGuest;
  }

  startLive(lesson?: LessonLink) {
    if (this.state.live) return;
    let room = this.state.room;
    if (lesson && !this.isGuest) {
      room = lesson.sessionId;
      updateMeta(this.id, { lesson });
      this.set({ lesson, room });
    }
    const cloudLesson = lesson ?? this.state.lesson;
    if (!this.isGuest) {
      if (!room) {
        room = String(Math.floor(100000 + Math.random() * 900000));
        updateMeta(this.id, { liveRoom: room });
      }
      const m = this.session.meta;
      this.session.doc.transact(() => {
        m.set('name', this.state.name);
        m.set('language', this.state.language);
        m.set('entry', this.state.entry ?? '');
        m.set('mode', this.state.mode);
        m.set('host', String(this.session.doc.clientID));
        m.set('hostName', displayName());
        m.set('ended', '');
      });
    }
    this.session.setUser(displayName());
    if (cloudLesson) {
      let lastErr = 0;
      this.session.connect(room!, {
        isTeacher: !this.isGuest,
        onError: (msg) => {
          if (Date.now() - lastErr < 4000) return;
          lastErr = Date.now();
          toast(/permission/i.test(msg) ? (this.isGuest ? 'Modifica non salvata: il docente ha attivato la sola visione' : 'Accesso alla lezione negato') : `Lezione: ${msg}`, 'err');
        },
      });
      this.offCloud();
      if (this.isGuest) {
        let first = true;
        this.offCloud = watchRoomMeta(room!, (m) => {
          if (!m) return;
          const wasFirst = first;
          first = false;
          const patch: Partial<WsState> = { mode: m.mode, canEdit: !m.active || m.mode === 'edit' };
          if (!m.active && this.state.live && !this.state.ended) this.endAsGuest(patch);
          else if (!wasFirst && m.mode !== this.state.mode && this.state.live) toast(m.mode === 'edit' ? 'Il docente ha abilitato la scrittura per tutti' : 'Il docente ha attivato la sola visione', 'info');
          this.set(patch);
        }, () => {
          toast('Non sei iscritto a questa classe o la lezione non è disponibile', 'err', 6000);
        });
      } else {
        this.offCloud = syncLessonMembers(cloudLesson.classId, cloudLesson.sessionId);
      }
    } else this.session.connect(room!);
    this.offRelay();
    this.offRelay = this.session.onRelayStatus((ok) => this.set({ relay: ok ? 'connected' : 'disconnected' }));
    this.set({ live: true, room, ended: false, relay: this.session.hasRelay ? (this.session.relayConnected ? 'connected' : 'connecting') : 'none', peers: this.session.peers() });
  }

  /** Il docente termina la lezione: gli studenti tengono la loro copia. */
  stopLive() {
    if (!this.state.live || this.isGuest) return;
    this.session.meta.set('ended', '1');
    const lesson = this.state.lesson;
    if (lesson) void endLesson(lesson.classId, lesson.sessionId);
    this.offCloud();
    this.offCloud = () => {};
    setTimeout(() => {
      this.offRelay();
      this.session.disconnect();
    }, 600);
    if (lesson) updateMeta(this.id, { lesson: undefined });
    this.set({ live: false, relay: 'none', peers: [], lesson: null, room: lesson ? null : this.state.room });
    return lesson;
  }

  /** Nuovo codice per la prossima lezione. */
  newRoom() {
    if (this.state.live) return;
    updateMeta(this.id, { liveRoom: undefined });
    this.set({ room: null });
  }

  setMode(mode: 'view' | 'edit') {
    if (this.isGuest) return;
    this.session.meta.set('mode', mode);
    if (this.state.lesson) void setLessonMode(this.state.lesson.classId, this.state.lesson.sessionId, mode);
    this.set({ mode });
  }

  setFollow(follow: boolean) {
    this.set({ follow });
    if (follow) this.onAwareness();
  }

  /** Il docente pubblica la riga del cursore per chi lo segue. */
  private cursorTimer = 0;
  publishCursor(line: number) {
    if (!this.state.live) return;
    clearTimeout(this.cursorTimer);
    this.cursorTimer = window.setTimeout(() => !this.destroyed && this.session.setLocalField('line', line), 80);
  }

  setUserName(name: string) {
    this.session.setUser(name);
  }

  sendChat(text: string) {
    const me = this.session.me;
    this.session.sendChat({ id: uid(), userId: me.id, name: me.name, color: me.color, text, at: new Date().toISOString() });
  }

  get myClientId() {
    return this.session.doc.clientID;
  }

  destroy() {
    this.destroyed = true;
    this.offRelay();
    this.offCloud();
    this.offChat();
    clearTimeout(this.dirtyTimer);
    clearTimeout(this.autoSaveTimer);
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      void this.persist();
    }
    this.detachEditor();
    this.session.files.unobserve(this.onFilesChanged);
    this.session.dirs.unobserve(this.onDirsChanged);
    this.session.meta.unobserve(this.onMeta);
    this.session.doc.off('update', this.onDocUpdate);
    this.session.awareness.off('change', this.onAwareness);
    [...this.models.keys()].forEach((p) => this.disposeModel(p));
    this.session.destroy();
  }
}

export function normalize(path: string) {
  return path.replace(/\\/g, '/').split('/').map((s) => s.trim()).filter((s) => s && s !== '.' && s !== '..').join('/');
}

export function getWsMeta(id: string) {
  return getMeta(id);
}
