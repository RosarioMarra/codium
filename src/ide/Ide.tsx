import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels';
import {
  Files, Search, Play, Radio, Settings, Home, Square, Share2, PanelLeft, PanelBottom, Columns2, Command as CmdIcon, Download, Link2, ChevronDown, Eye,
  Code2, TerminalSquare, MoreHorizontal,
} from 'lucide-react';
import { monaco } from '../lib/monaco';
import { LogoMark } from '../components/LogoMark';
import { IdeCtx, type Command, type IdeApi, type PanelTab, type Problem, type SideView } from './context';
import type { Workspace } from './workspace';
import { TerminalBuffer } from './terminal';
import { startRun, type RunHandle } from '../lib/runners';
import { isRunnable, runKindFor, getLanguage, languageFromPath } from '../lib/languages';
import { getSettings, setSettings, THEMES, useSettings } from '../lib/settings';
import { canPrettier, formatCode } from '../lib/format';
import { download, encodeShare, shareUrl, zipFiles } from '../lib/share';
import { toast } from '../lib/toast';
import { useDialog } from '../components/dialogs';
import { Avatar, IconButton, Kbd, Modal } from '../components/ui';
import { ContextMenu, type MenuState } from './ContextMenu';
import Explorer from './Explorer';
import SearchView from './SearchView';
import RunView from './RunView';
import LiveView from './LiveView';
import SettingsView, { SHORTCUTS } from './SettingsView';
import EditorArea from './EditorArea';
import BottomPanel from './BottomPanel';
import Preview from './Preview';
import Palette, { type PaletteMode } from './Palette';
import StatusBar from './StatusBar';
import { isMobileNow, useMobile } from '../lib/useMobile';
import { useSyncExternalStore } from 'react';

/** Su smartphone l'IDE mostra una vista alla volta, scelta dalla barra in basso. */
type MobilePane = 'code' | 'output' | 'preview' | SideView;

const CMD_LABEL: Record<string, string> = { python: 'python', javascript: 'node', typescript: 'tsx', sql: 'sqlite3' };

export default function Ide({ ws }: { ws: Workspace }) {
  const navigate = useNavigate();
  const dialog = useDialog();
  const settings = useSettings();
  const st = useSyncExternalStore(ws.subscribe, ws.getState);
  const term = useMemo(() => new TerminalBuffer(), []);

  const [sideView, setSideViewRaw] = useState<SideView>(ws.isGuest || ws.state.live ? 'live' : 'explorer');
  const [sideOpen, setSideOpen] = useState(true);
  const [panelOpen, setPanelOpen] = useState(true);
  const [panelTab, setPanelTab] = useState<PanelTab>('terminal');
  const [previewOpen, setPreviewOpen] = useState(() => getLanguage(st.language).run === 'web');
  const [palette, setPalette] = useState<PaletteMode | null>(null);
  const [zen, setZen] = useState(false);
  const [showKeys, setShowKeys] = useState(false);
  const [running, setRunning] = useState(false);
  const [waitingInput, setWaitingInput] = useState<string | null>(null);
  const [stdin, setStdin] = useState('');
  const [interactive, setInteractive] = useState(true);
  const [problems, setProblems] = useState<Problem[]>([]);
  const [cursor, setCursor] = useState({ line: 1, column: 1, selected: 0 });
  const [menu, setMenu] = useState<MenuState | null>(null);
  const handle = useRef<RunHandle | null>(null);
  const mobile = useMobile();
  const [mpane, setMpane] = useState<MobilePane>('code');

  useEffect(() => {
    document.title = `${st.name} — Codium`;
  }, [st.name]);

  const runTarget = st.active && isRunnable(st.active) && runKindFor(st.active) !== 'markdown' ? st.active : st.entry;

  const setSideView = useCallback((v: SideView) => {
    setSideViewRaw(v);
    setSideOpen(true);
    setMpane(v);
  }, []);
  const showPanel = useCallback((tab?: PanelTab) => {
    setPanelOpen(true);
    if (tab) setPanelTab(tab);
    setMpane('output');
  }, []);
  const togglePreview = useCallback((open?: boolean) => {
    if (isMobileNow()) {
      setPreviewOpen(true);
      setMpane((p) => (open ?? p !== 'preview' ? 'preview' : 'code'));
      return;
    }
    setPreviewOpen((o) => open ?? !o);
  }, []);

  // su smartphone, aprendo un file dalla lista si torna al codice
  useEffect(() => {
    if (isMobileNow() && st.active) setMpane((p) => (p === 'explorer' || p === 'search' ? 'code' : p));
  }, [st.active]);

  // ---------- esecuzione ----------
  const stop = useCallback(() => {
    handle.current?.stop();
  }, []);

  const run = useCallback((path?: string) => {
    const target = path ?? runTarget;
    if (!target) {
      toast('Nessun file da eseguire: apri un file o scegli il file principale', 'err');
      return;
    }
    const kind = runKindFor(target);
    void ws.saveAll({ silent: true });
    if (kind === 'web' || kind === 'markdown') {
      if (kind === 'web' && st.active !== target) ws.open(target);
      setPreviewOpen(true);
      if (isMobileNow()) setMpane('preview');
      return;
    }
    if (kind === 'none') {
      toast(`Non so come eseguire ${target}`, 'err');
      return;
    }
    handle.current?.stop();
    if (getSettings().clearTerminalOnRun) term.clear();
    showPanel('terminal');
    const lang = languageFromPath(target);
    term.write('cmd', `▶ ${CMD_LABEL[kind] ?? lang?.id ?? kind} ${target}\n`);
    setRunning(true);
    setWaitingInput(null);
    const h = startRun(
      { files: ws.files(), entry: target, stdin, interactive },
      {
        onOut: (s) => term.write('out', s),
        onErr: (s) => term.write('err', s),
        onSys: (s) => term.write('sys', s),
        onTable: (columns, rows) => term.push({ k: 'table', columns, rows }),
        onInput: (prompt) => {
          term.write('out', prompt);
          setWaitingInput(prompt);
        },
        onClear: () => term.clear(),
      },
    );
    handle.current = h;
    void h.done.then(({ code, ms }) => {
      if (handle.current !== h) return;
      handle.current = null;
      setRunning(false);
      setWaitingInput(null);
      const time = ms >= 1000 ? `${(ms / 1000).toFixed(2)} s` : `${ms} ms`;
      if (code !== 130) term.write(code === 0 ? 'ok' : 'err', `\n${code === 0 ? '✓' : '✗'} Terminato con codice ${code} · ${time}\n`);
    });
  }, [runTarget, ws, st.active, stdin, interactive, term, showPanel]);

  const sendInput = useCallback((s: string | null) => {
    setWaitingInput(null);
    handle.current?.sendInput(s);
  }, []);

  useEffect(() => () => handle.current?.stop(), []);

  // ---------- formattazione e salvataggio ----------
  const format = useCallback(async (path?: string) => {
    const p = path ?? ws.getState().active;
    if (!p) return;
    if (!canPrettier(p)) {
      toast(`Nessun formattatore disponibile per ${p.split('.').pop()?.toUpperCase()}`);
      return;
    }
    try {
      const out = await formatCode(p, ws.content(p), getSettings().tabSize);
      if (out !== null) ws.replaceContent(p, out);
    } catch (ex) {
      toast(`Impossibile formattare: ${(ex as Error).message.split('\n')[0]}`, 'err');
    }
  }, [ws]);

  const save = useCallback(async () => {
    const a = ws.getState().active;
    if (getSettings().formatOnSave && a && canPrettier(a)) await format(a);
    await ws.saveAll();
  }, [ws, format]);

  // ---------- problemi (marker di Monaco) ----------
  useEffect(() => {
    let t = 0;
    const prefix = `/${ws.id}/`;
    const compute = () => {
      const out: Problem[] = [];
      for (const m of monaco.editor.getModelMarkers({})) {
        if (!m.resource.path.startsWith(prefix)) continue;
        if (m.severity < monaco.MarkerSeverity.Warning) continue;
        out.push({
          path: m.resource.path.slice(prefix.length), message: m.message, line: m.startLineNumber, column: m.startColumn,
          severity: m.severity === monaco.MarkerSeverity.Error ? 'error' : 'warning', source: m.source || (typeof m.code === 'string' ? m.code : undefined),
        });
      }
      out.sort((a, b) => a.path.localeCompare(b.path) || a.line - b.line);
      setProblems(out);
    };
    const d = monaco.editor.onDidChangeMarkers(() => {
      clearTimeout(t);
      t = window.setTimeout(compute, 250);
    });
    compute();
    return () => { clearTimeout(t); d.dispose(); };
  }, [ws]);

  // ---------- condivisione ----------
  const copyShareLink = useCallback(async () => {
    const code = await encodeShare({ name: st.name, language: st.language, entry: st.entry, files: ws.files() });
    const url = shareUrl(code);
    try {
      await navigator.clipboard.writeText(url);
      toast(url.length > 60_000 ? 'Link copiato (molto lungo: per progetti grandi preferisci lo ZIP)' : 'Link di condivisione copiato: chi lo apre riceve una copia del progetto', 'ok', 4500);
    } catch {
      await dialog.prompt('Copia questo link:', url, 'Link di condivisione');
    }
  }, [st.name, st.language, st.entry, ws, dialog]);

  const downloadZip = useCallback(() => {
    const safe = st.name.replace(/[^\w.-]+/g, '-').replace(/^-|-$/g, '') || 'progetto';
    download(`${safe}.zip`, zipFiles(ws.files(), safe) as BlobPart, 'application/zip');
  }, [st.name, ws]);

  const newFile = useCallback(async () => {
    const p = await dialog.prompt('Nome del nuovo file (puoi indicare cartelle, es. src/utils.py):', '', 'Nuovo file');
    if (p) ws.createFile(p);
  }, [dialog, ws]);

  const renameProject = useCallback(async () => {
    const n = await dialog.prompt('Nome del progetto:', st.name, 'Rinomina progetto');
    if (n?.trim()) ws.rename_project(n.trim());
  }, [dialog, st.name, ws]);

  // ---------- comandi ----------
  const commands: Command[] = useMemo(() => {
    const c: Command[] = [
      { id: 'run.start', category: 'Esegui', label: 'Esegui file', keys: 'Ctrl+Invio', run: () => run() },
      { id: 'run.stop', category: 'Esegui', label: 'Interrompi esecuzione', keys: 'Shift+F5', run: stop },
      { id: 'file.new', category: 'File', label: 'Nuovo file…', keys: 'Alt+N', run: () => void newFile() },
      { id: 'file.newFolder', category: 'File', label: 'Nuova cartella…', run: async () => { const p = await dialog.prompt('Nome della cartella:', '', 'Nuova cartella'); if (p) ws.createDir(p); } },
      { id: 'file.save', category: 'File', label: 'Salva', keys: 'Ctrl+S', run: () => void save() },
      { id: 'file.close', category: 'File', label: 'Chiudi scheda', keys: 'Alt+W', run: () => { const a = ws.getState().active; if (a) ws.close(a); } },
      { id: 'file.closeAll', category: 'File', label: 'Chiudi tutte le schede', run: () => ws.closeAll() },
      { id: 'file.download', category: 'File', label: 'Scarica file corrente', run: () => { const a = ws.getState().active; if (a) download(a.split('/').pop()!, ws.content(a), 'text/plain'); } },
      { id: 'file.setEntry', category: 'File', label: 'Imposta il file corrente come principale', run: () => { const a = ws.getState().active; if (a && isRunnable(a)) { ws.setEntry(a); toast(`${a} è il file principale`, 'ok'); } } },
      { id: 'project.zip', category: 'Progetto', label: 'Scarica progetto (.zip)', run: downloadZip },
      { id: 'project.share', category: 'Progetto', label: 'Copia link di condivisione', run: () => void copyShareLink() },
      { id: 'project.rename', category: 'Progetto', label: 'Rinomina progetto…', run: () => void renameProject() },
      { id: 'live.start', category: 'Lezione', label: 'Avvia o gestisci la lezione live', run: () => setSideView('live') },
      ...(ws.isHost && st.live ? [{ id: 'live.view', category: 'Lezione', label: 'Modalità solo visione per gli studenti', run: () => ws.setMode('view') }, { id: 'live.edit', category: 'Lezione', label: 'Permetti a tutti di scrivere', run: () => ws.setMode('edit') }, { id: 'live.stop', category: 'Lezione', label: 'Termina lezione', run: () => ws.stopLive() }] : []),
      { id: 'editor.format', category: 'Editor', label: 'Formatta documento', keys: 'Shift+Alt+F', run: () => void format() },
      { id: 'editor.wordWrap', category: 'Editor', label: 'Attiva/disattiva a capo automatico', keys: 'Alt+Z', run: () => setSettings({ wordWrap: !getSettings().wordWrap }) },
      { id: 'editor.minimap', category: 'Editor', label: 'Attiva/disattiva minimappa', run: () => setSettings({ minimap: !getSettings().minimap }) },
      { id: 'editor.fontUp', category: 'Editor', label: 'Ingrandisci carattere', run: () => setSettings({ fontSize: Math.min(28, getSettings().fontSize + 1) }) },
      { id: 'editor.fontDown', category: 'Editor', label: 'Riduci carattere', run: () => setSettings({ fontSize: Math.max(10, getSettings().fontSize - 1) }) },
      { id: 'editor.autoSave', category: 'File', label: 'Attiva/disattiva salvataggio automatico', run: () => setSettings({ autoSave: !getSettings().autoSave }) },
      { id: 'view.explorer', category: 'Vista', label: 'Esplora risorse', keys: 'Ctrl+Shift+E', run: () => setSideView('explorer') },
      { id: 'view.search', category: 'Vista', label: 'Cerca nei file', keys: 'Ctrl+Shift+F', run: () => setSideView('search') },
      { id: 'view.run', category: 'Vista', label: 'Configurazione di esecuzione', run: () => setSideView('run') },
      { id: 'view.live', category: 'Vista', label: 'Lezione live e chat', run: () => setSideView('live') },
      { id: 'view.settings', category: 'Preferenze', label: 'Impostazioni', run: () => setSideView('settings') },
      { id: 'view.toggleSidebar', category: 'Vista', label: 'Mostra/nascondi barra laterale', keys: 'Ctrl+B', run: () => setSideOpen((o) => !o) },
      { id: 'view.togglePanel', category: 'Vista', label: 'Mostra/nascondi pannello', keys: 'Ctrl+J', run: () => setPanelOpen((o) => !o) },
      { id: 'view.terminal', category: 'Vista', label: 'Terminale', run: () => showPanel('terminal') },
      { id: 'view.console', category: 'Vista', label: 'Console interattiva (REPL)', run: () => showPanel('console') },
      { id: 'view.problems', category: 'Vista', label: 'Problemi', run: () => showPanel('problems') },
      { id: 'view.preview', category: 'Vista', label: 'Mostra/nascondi anteprima', keys: 'Ctrl+Shift+V', run: () => togglePreview() },
      { id: 'view.zen', category: 'Vista', label: 'Modalità Zen', run: () => setZen((z) => !z) },
      { id: 'terminal.clear', category: 'Terminale', label: 'Pulisci terminale', run: () => term.clear() },
      { id: 'go.line', category: 'Vai', label: 'Vai alla riga…', keys: 'Ctrl+G', run: () => setPalette('line') },
      { id: 'go.file', category: 'Vai', label: 'Vai al file…', keys: 'Ctrl+P', run: () => setPalette('files') },
      { id: 'go.home', category: 'Vai', label: 'Torna ai progetti', run: () => navigate('/progetti') },
      { id: 'help.shortcuts', category: 'Aiuto', label: 'Scorciatoie da tastiera', run: () => setShowKeys(true) },
      ...THEMES.map((t) => ({ id: `theme.${t.id}`, category: 'Tema', label: t.label, run: () => setSettings({ theme: t.id }) })),
    ];
    if (st.disk === 'ok') c.push({ id: 'disk.reload', category: 'File', label: 'Ricarica dalla cartella del computer', run: () => void ws.reloadFromDisk() });
    if (st.disk === 'needs-permission') c.push({ id: 'disk.grant', category: 'File', label: 'Consenti accesso alla cartella', run: () => void ws.grantDisk() });
    return c;
  }, [run, stop, newFile, dialog, ws, save, downloadZip, copyShareLink, renameProject, setSideView, format, showPanel, togglePreview, term, navigate, st.disk, st.live]);

  const exec = useCallback((id: string) => commands.find((c) => c.id === id)?.run(), [commands]);

  // ---------- scorciatoie globali ----------
  const execRef = useRef(exec);
  execRef.current = exec;
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      let id: string | null = null;
      if (mod && !e.shiftKey && !e.altKey && k === 's') id = 'file.save';
      else if ((mod && k === 'enter') || (e.key === 'F5' && !e.shiftKey && !mod)) id = 'run.start';
      else if (e.key === 'F5' && e.shiftKey) id = 'run.stop';
      else if (mod && !e.shiftKey && k === 'p') id = 'go.file';
      else if ((mod && e.shiftKey && k === 'p') || e.key === 'F1') id = '__palette';
      else if (mod && !e.shiftKey && k === 'b') id = 'view.toggleSidebar';
      else if (mod && !e.shiftKey && (k === 'j' || e.key === '`')) id = 'view.togglePanel';
      else if (mod && e.shiftKey && k === 'e') id = 'view.explorer';
      else if (mod && e.shiftKey && k === 'f') id = 'view.search';
      else if (mod && e.shiftKey && k === 'v') id = 'view.preview';
      else if (mod && !e.shiftKey && k === 'g') id = 'go.line';
      else if (e.shiftKey && e.altKey && (k === 'f' || e.code === 'KeyF')) id = 'editor.format';
      else if (e.altKey && !mod && !e.shiftKey && e.code === 'KeyN') id = 'file.new';
      else if (e.altKey && !mod && !e.shiftKey && e.code === 'KeyW') id = 'file.close';
      else if (e.altKey && !mod && !e.shiftKey && e.code === 'KeyZ') id = 'editor.wordWrap';
      else if (e.key === 'Escape' && zenRef.current && !document.querySelector('[role="dialog"], .monaco-editor .suggest-widget.visible, .find-widget.visible')) id = 'view.zen';
      if (!id) return;
      e.preventDefault();
      e.stopPropagation();
      if (id === '__palette') setPalette('commands');
      else execRef.current(id);
    };
    window.addEventListener('keydown', h, true);
    return () => window.removeEventListener('keydown', h, true);
  }, []);
  const zenRef = useRef(zen);
  zenRef.current = zen;

  // avviso se si chiude con modifiche non salvate
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => {
      if (ws.getState().dirty.size && (!getSettings().autoSave || ws.getState().disk === 'needs-permission')) e.preventDefault();
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [ws]);

  const api: IdeApi = {
    ws, term, running, waitingInput, runTarget, run, stop, sendInput, stdin, setStdin, interactive, setInteractive,
    commands, exec, problems, showPanel, setSideView, openPalette: setPalette, previewOpen, togglePreview, format, cursor, setCursor,
  };

  const canPreview = st.paths.some((p) => /\.html?$/.test(p)) || (st.active && runKindFor(st.active) === 'markdown');
  const showPreview = previewOpen && Boolean(canPreview);
  const activity: { id: SideView; icon: typeof Files; label: string; badge?: number }[] = [
    { id: 'explorer', icon: Files, label: 'Esplora risorse (Ctrl+Shift+E)', badge: st.dirty.size || undefined },
    { id: 'search', icon: Search, label: 'Cerca (Ctrl+Shift+F)' },
    { id: 'run', icon: Play, label: 'Esegui' },
    { id: 'live', icon: Radio, label: 'Lezione live', badge: st.live ? st.peers.length : undefined },
  ];
  const lang = getLanguage(st.language);
  const others = st.peers.filter((p) => p.clientId !== ws.myClientId);

  return (
    <IdeCtx.Provider value={api}>
      <div className="flex h-full flex-col overflow-hidden bg-ide-bg text-ide-fg">
        {!zen && (
          <header className="flex h-12 shrink-0 items-center gap-1.5 border-b border-ide-border bg-ide-bar px-2 md:h-10 md:gap-2">
            <Link to="/progetti" className="flex items-center gap-1.5 rounded-md px-1.5 py-1 hover:bg-ide-hover" title="Tutti i progetti">
              <LogoMark size={24} className="text-ide-fg" />
            </Link>
            <button onClick={() => void renameProject()} className="flex min-w-0 items-center gap-2 rounded-md px-1.5 py-1 hover:bg-ide-hover" title="Rinomina progetto">
              <span className="size-2.5 shrink-0 rounded-sm" style={{ background: lang.color }} />
              <span className="truncate text-sm font-medium">{st.name}</span>
              {st.disk !== 'none' && <span className="hidden rounded md:inline bg-ide-active px-1.5 text-[10px] text-ide-muted">cartella locale</span>}
              {ws.isGuest && <span className="shrink-0 truncate rounded bg-ide-ok/20 px-1.5 text-[10px] text-ide-ok">{st.ended ? 'lezione terminata' : st.mode === 'view' ? 'lezione · solo visione' : 'lezione'}</span>}
              {ws.isHost && st.live && <span className="shrink-0 truncate rounded bg-ide-ok/20 px-1.5 font-mono text-[10px] text-ide-ok">{st.lesson ? `live · ${st.lesson.className}` : `lezione ${st.room}`}</span>}
            </button>
            <div className="hidden flex-1 justify-center px-2 md:flex">
              <button
                onClick={() => setPalette('files')}
                className="flex h-7 w-full max-w-md items-center gap-2 rounded-md border border-ide-border bg-ide-input px-2.5 text-xs text-ide-dim hover:border-ide-dim"
              >
                <Search className="size-3.5" />
                <span className="truncate">Cerca file e comandi</span>
                <span className="ml-auto hidden sm:inline"><Kbd>Ctrl+P</Kbd></span>
              </button>
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-1 md:ml-0">
              <IconButton title="Cerca file e comandi" className="md:hidden" onClick={() => setPalette('files')}><Search className="size-4" /></IconButton>
              {others.length > 0 && (
                <button className="mr-1 hidden -space-x-1.5 sm:flex" onClick={() => setSideView('live')} title="Partecipanti">
                  {others.slice(0, 4).map((p) => <Avatar key={p.clientId} name={p.name} color={p.color} size={22} />)}
                </button>
              )}
              <div className="flex items-center overflow-hidden rounded-md">
                {running ? (
                  <button onClick={stop} className="flex h-8 items-center md:h-7 gap-1.5 bg-ide-err/90 px-3 text-xs font-medium text-white hover:bg-ide-err" title="Interrompi (Shift+F5)">
                    <Square className="size-3 fill-current" /> Stop
                  </button>
                ) : (
                  <button onClick={() => run()} disabled={!runTarget} className="flex h-8 items-center md:h-7 gap-1.5 bg-ide-ok/90 px-3 text-xs font-semibold text-black hover:bg-ide-ok disabled:opacity-40" title="Esegui (Ctrl+Invio)">
                    <Play className="size-3.5 fill-current" /> Esegui
                    {runTarget && <span className="hidden max-w-32 truncate font-normal opacity-75 md:inline">{runTarget.split('/').pop()}</span>}
                  </button>
                )}
                <button
                  className="hidden h-7 items-center border-l border-black/20 md:flex bg-ide-ok/80 px-1 text-black hover:bg-ide-ok"
                  title="Scegli cosa eseguire"
                  onClick={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    const list = st.paths.filter((p) => isRunnable(p) && runKindFor(p) !== 'markdown');
                    setMenu({ x: r.right - 220, y: r.bottom + 4, items: [
                      ...list.slice(0, 15).map((p) => ({ label: p, icon: p === st.entry ? <span className="text-ide-accent">★</span> : undefined, onClick: () => run(p) })),
                      { separator: true },
                      { label: 'Configurazione di esecuzione…', onClick: () => setSideView('run') },
                    ] });
                  }}
                >
                  <ChevronDown className="size-3.5" />
                </button>
              </div>
              {canPreview && !mobile && <IconButton title="Anteprima (Ctrl+Shift+V)" active={showPreview} onClick={() => togglePreview()}><Eye className="size-4" /></IconButton>}
              <IconButton title="Condividi" onClick={(e) => {
                const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
                setMenu({ x: r.right - 240, y: r.bottom + 4, items: [
                  { label: 'Copia link di condivisione', icon: <Link2 className="size-3.5" />, onClick: () => void copyShareLink() },
                  { label: 'Scarica progetto (.zip)', icon: <Download className="size-3.5" />, onClick: downloadZip },
                  { separator: true },
                  { label: st.live ? 'Lezione live in corso' : 'Lezione live…', icon: <Radio className="size-3.5" />, onClick: () => setSideView('live') },
                ] });
              }}><Share2 className="size-4" /></IconButton>
              {!mobile && (
                <>
                  <span className="mx-1 h-5 w-px bg-ide-border" />
                  <IconButton title="Barra laterale (Ctrl+B)" active={sideOpen} onClick={() => setSideOpen((o) => !o)}><PanelLeft className="size-4" /></IconButton>
                  <IconButton title="Pannello (Ctrl+J)" active={panelOpen} onClick={() => setPanelOpen((o) => !o)}><PanelBottom className="size-4" /></IconButton>
                  <IconButton title="Tavolozza comandi (Ctrl+Shift+P)" onClick={() => setPalette('commands')}><CmdIcon className="size-4" /></IconButton>
                </>
              )}
            </div>
          </header>
        )}

        {mobile ? (
          <MobileBody
            pane={mpane}
            setPane={setMpane}
            canPreview={Boolean(canPreview)}
            panelTab={panelTab}
            setPanelTab={setPanelTab}
            running={running}
            liveBadge={st.live ? st.peers.length : undefined}
            dirty={st.dirty.size}
            openMore={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              setMenu({ x: r.right - 230, y: r.top - 8 - 6 * 34, items: [
                { label: 'Cerca nei file', icon: <Search className="size-3.5" />, onClick: () => setSideView('search') },
                { label: 'Configurazione di esecuzione', icon: <Play className="size-3.5" />, onClick: () => setSideView('run') },
                { label: 'Impostazioni', icon: <Settings className="size-3.5" />, onClick: () => setSideView('settings') },
                { label: 'Tutti i comandi', icon: <CmdIcon className="size-3.5" />, onClick: () => setPalette('commands') },
                { separator: true },
                { label: 'Tutti i progetti', icon: <Home className="size-3.5" />, onClick: () => navigate('/progetti') },
              ] });
            }}
          />
        ) : (
        <div className="flex min-h-0 flex-1">
          {!zen && (
            <nav className="flex w-12 shrink-0 flex-col items-center gap-1 border-r border-ide-border bg-ide-bar py-2" aria-label="Viste">
              {activity.map((a) => {
                const on = sideOpen && sideView === a.id;
                return (
                  <button
                    key={a.id}
                    title={a.label}
                    aria-label={a.label}
                    aria-pressed={on}
                    onClick={() => (on ? setSideOpen(false) : setSideView(a.id))}
                    className={`relative flex size-10 items-center justify-center rounded-lg ${on ? 'text-ide-fg' : 'text-ide-dim hover:text-ide-muted'}`}
                  >
                    {on && <span className="absolute left-[-4px] top-2 bottom-2 w-0.5 rounded bg-ide-accent" />}
                    <a.icon className="size-5" strokeWidth={1.6} />
                    {a.badge ? <span className="absolute right-1 bottom-1 min-w-4 rounded-full bg-ide-accent px-1 text-center text-[9px] font-bold leading-4 text-ide-accent-fg">{a.badge}</span> : null}
                  </button>
                );
              })}
              <div className="flex-1" />
              <Link to="/progetti" title="Tutti i progetti" aria-label="Tutti i progetti" className="flex size-10 items-center justify-center rounded-lg text-ide-dim hover:text-ide-muted"><Home className="size-5" strokeWidth={1.6} /></Link>
              <button
                title="Impostazioni"
                aria-label="Impostazioni"
                onClick={() => (sideOpen && sideView === 'settings' ? setSideOpen(false) : setSideView('settings'))}
                className={`flex size-10 items-center justify-center rounded-lg ${sideOpen && sideView === 'settings' ? 'text-ide-fg' : 'text-ide-dim hover:text-ide-muted'}`}
              >
                <Settings className="size-5" strokeWidth={1.6} />
              </button>
            </nav>
          )}

          <PanelGroup direction="horizontal" autoSaveId="codium-h" className="min-w-0 flex-1">
            {sideOpen && !zen && (
              <>
                <Panel id="side" order={1} defaultSize={20} minSize={12} maxSize={45} className="bg-ide-side">
                  {sideView === 'explorer' && <Explorer />}
                  {sideView === 'search' && <SearchView />}
                  {sideView === 'run' && <RunView />}
                  {sideView === 'live' && <LiveView />}
                  {sideView === 'settings' && <SettingsView />}
                </Panel>
                <PanelResizeHandle className="resize-h" />
              </>
            )}
            <Panel id="main" order={2} minSize={25}>
              <PanelGroup direction="vertical" autoSaveId="codium-v">
                <Panel id="editor" order={1} minSize={20}>
                  <PanelGroup direction="horizontal" autoSaveId="codium-e">
                    <Panel id="code" order={1} minSize={20}>
                      <EditorArea />
                    </Panel>
                    {showPreview && (
                      <>
                        <PanelResizeHandle className="resize-h" />
                        <Panel id="preview" order={2} defaultSize={45} minSize={15}>
                          <Preview onClose={() => setPreviewOpen(false)} />
                        </Panel>
                      </>
                    )}
                  </PanelGroup>
                </Panel>
                {panelOpen && !zen && (
                  <>
                    <PanelResizeHandle className="resize-v" />
                    <Panel id="panel" order={2} defaultSize={32} minSize={10}>
                      <BottomPanel tab={panelTab} setTab={setPanelTab} onClose={() => setPanelOpen(false)} />
                    </Panel>
                  </>
                )}
              </PanelGroup>
            </Panel>
          </PanelGroup>
        </div>
        )}

        {!zen && !mobile && <StatusBar onLive={() => setSideView('live')} />}
        {zen && (
          <button onClick={() => setZen(false)} className="fixed right-3 bottom-3 z-40 flex items-center gap-1.5 rounded-full border border-ide-border bg-ide-raised px-3 py-1 text-xs text-ide-muted shadow-lg hover:text-ide-fg">
            <Columns2 className="size-3.5" /> Esci da Zen <Kbd>Esc</Kbd>
          </button>
        )}
      </div>
      {palette && <Palette mode={palette} onClose={() => setPalette(null)} />}
      <ContextMenu menu={menu} onClose={() => setMenu(null)} />
      <Modal open={showKeys} onClose={() => setShowKeys(false)} title="Scorciatoie da tastiera" wide>
        <div className="grid gap-x-8 gap-y-1.5 sm:grid-cols-2">
          {SHORTCUTS.map(([k, d]) => (
            <div key={k} className="flex items-center justify-between gap-2 text-sm">
              <span className="text-ide-muted">{d}</span>
              <Kbd>{k}</Kbd>
            </div>
          ))}
        </div>
      </Modal>
      <span hidden>{settings.theme}</span>
    </IdeCtx.Provider>
  );
}

function MobileBody({ pane, setPane, canPreview, panelTab, setPanelTab, running, liveBadge, dirty, openMore }: {
  pane: MobilePane;
  setPane: (p: MobilePane) => void;
  canPreview: boolean;
  panelTab: PanelTab;
  setPanelTab: (t: PanelTab) => void;
  running: boolean;
  liveBadge?: number;
  dirty: number;
  openMore: (e: React.MouseEvent<HTMLButtonElement>) => void;
}) {
  const layer = (on: boolean) => `absolute inset-0 ${on ? '' : 'invisible pointer-events-none'}`;
  const side = pane === 'explorer' || pane === 'search' || pane === 'run' || pane === 'live' || pane === 'settings';
  const tabs: { id: MobilePane; label: string; icon: typeof Files; badge?: number | boolean }[] = [
    { id: 'explorer', label: 'File', icon: Files, badge: dirty || undefined },
    { id: 'code', label: 'Codice', icon: Code2 },
    { id: 'output', label: 'Output', icon: TerminalSquare, badge: running },
    ...(canPreview ? [{ id: 'preview' as MobilePane, label: 'Anteprima', icon: Eye }] : []),
    { id: 'live', label: 'Live', icon: Radio, badge: liveBadge },
  ];
  return (
    <>
      <div className="relative min-h-0 flex-1">
        <div className={layer(pane === 'code')}><EditorArea /></div>
        <div className={layer(pane === 'output')}>
          <BottomPanel tab={panelTab} setTab={setPanelTab} onClose={() => setPane('code')} />
        </div>
        {pane === 'preview' && canPreview && <div className="absolute inset-0"><Preview onClose={() => setPane('code')} /></div>}
        {side && (
          <div className="absolute inset-0 overflow-auto bg-ide-side">
            {pane === 'explorer' && <Explorer />}
            {pane === 'search' && <SearchView />}
            {pane === 'run' && <RunView />}
            {pane === 'live' && <LiveView />}
            {pane === 'settings' && <SettingsView />}
          </div>
        )}
      </div>
      <nav className="flex shrink-0 items-stretch border-t border-ide-border bg-ide-bar pb-[env(safe-area-inset-bottom)]" aria-label="Viste">
        {tabs.map((t) => {
          const on = pane === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setPane(t.id)}
              aria-pressed={on}
              className={`relative flex h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${on ? 'text-ide-accent' : 'text-ide-dim'}`}
            >
              <t.icon className="size-5" strokeWidth={on ? 2 : 1.6} />
              {t.label}
              {t.badge ? (
                typeof t.badge === 'number'
                  ? <span className="absolute top-1.5 left-1/2 ml-2 min-w-4 rounded-full bg-ide-accent px-1 text-center text-[9px] font-bold leading-4 text-ide-accent-fg">{t.badge}</span>
                  : <span className="absolute top-2 left-1/2 ml-2.5 size-2 animate-pulse rounded-full bg-ide-ok" />
              ) : null}
            </button>
          );
        })}
        <button onClick={openMore} className={`flex h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${pane === 'search' || pane === 'run' || pane === 'settings' ? 'text-ide-accent' : 'text-ide-dim'}`}>
          <MoreHorizontal className="size-5" strokeWidth={1.6} />
          Altro
        </button>
      </nav>
    </>
  );
}
