import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useMobile } from '../lib/useMobile';
import { ChevronRight, Columns2, Eye, MoreHorizontal, Play, Square, X, Circle, Sparkles, FilePlus2, Search, Command as CmdIcon, FolderOpen } from 'lucide-react';
import { monaco } from '../lib/monaco';
import { useSettings, THEMES } from '../lib/settings';
import { isRunnable, runKindFor } from '../lib/languages';
import { useIde, useWs } from './context';
import { FileIcon } from './FileIcon';
import { ContextMenu, type MenuState } from './ContextMenu';
import { IconButton, Kbd } from '../components/ui';
import { toast } from '../lib/toast';

export default function EditorArea() {
  const ide = useIde();
  const { ws } = ide;
  const tabs = useWs((s) => s.tabs);
  const active = useWs((s) => s.active);
  const settings = useSettings();
  const canEdit = useWs((s) => s.canEdit);
  const mobile = useMobile();
  const host = useRef<HTMLDivElement>(null);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);

  // crea l'editor una sola volta
  useEffect(() => {
    const s = settings;
    const ed = monaco.editor.create(host.current!, {
      model: null,
      automaticLayout: true,
      theme: THEMES.find((t) => t.id === s.theme)?.monaco ?? 'codium-dark',
      fontSize: s.fontSize,
      fontFamily: s.fontFamily,
      fontLigatures: s.ligatures,
      tabSize: s.tabSize,
      wordWrap: s.wordWrap ? 'on' : 'off',
      minimap: { enabled: s.minimap, renderCharacters: false, scale: 1 },
      lineNumbers: s.lineNumbers ? 'on' : 'off',
      stickyScroll: { enabled: s.stickyScroll },
      bracketPairColorization: { enabled: s.bracketColors },
      guides: { bracketPairs: 'active', indentation: true },
      renderWhitespace: s.renderWhitespace ? 'all' : 'selection',
      smoothScrolling: true,
      cursorBlinking: 'smooth',
      cursorSmoothCaretAnimation: 'on',
      padding: { top: 8 },
      scrollBeyondLastLine: false,
      linkedEditing: true,
      formatOnPaste: false,
      suggest: { preview: true, showStatusBar: true },
      inlineSuggest: { enabled: true },
      quickSuggestions: { other: true, comments: false, strings: true },
      fixedOverflowWidgets: true,
      'semanticHighlighting.enabled': true,
      mouseWheelZoom: true,
    });
    editorRef.current = ed;
    ws.attachEditor(ed);
    const d1 = ed.onDidChangeCursorSelection((e) => {
      const sel = e.selection;
      const m = ed.getModel();
      ide.setCursor({ line: sel.positionLineNumber, column: sel.positionColumn, selected: m ? m.getValueInRange(sel).length : 0 });
      if (ws.isHost) ws.publishCursor(sel.positionLineNumber);
    });
    // la prima modifica fissa la scheda in anteprima
    const d2 = ed.onDidChangeModelContent(() => {
      const a = ws.getState().active;
      if (a) ws.pin(a);
    });
    return () => {
      d1.dispose();
      d2.dispose();
      ws.detachEditor();
      ed.dispose();
      editorRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ws]);

  // impostazioni
  useEffect(() => {
    const ed = editorRef.current;
    if (!ed) return;
    monaco.editor.setTheme(THEMES.find((t) => t.id === settings.theme)?.monaco ?? 'codium-dark');
    ed.updateOptions({
      fontSize: settings.fontSize, fontFamily: settings.fontFamily, fontLigatures: settings.ligatures, tabSize: settings.tabSize,
      wordWrap: settings.wordWrap ? 'on' : 'off', minimap: { enabled: settings.minimap, renderCharacters: false },
      lineNumbers: settings.lineNumbers ? 'on' : 'off', stickyScroll: { enabled: settings.stickyScroll },
      bracketPairColorization: { enabled: settings.bracketColors }, renderWhitespace: settings.renderWhitespace ? 'all' : 'selection',
    });
    monaco.editor.getModels().forEach((m) => m.updateOptions({ tabSize: settings.tabSize }));
  }, [settings]);

  // su smartphone: più spazio per il codice
  useEffect(() => {
    editorRef.current?.updateOptions(mobile
      ? { minimap: { enabled: false }, lineNumbersMinChars: 2, folding: false, glyphMargin: false, lineDecorationsWidth: 6, stickyScroll: { enabled: false }, wordWrap: 'on' }
      : { minimap: { enabled: settings.minimap, renderCharacters: false }, lineNumbersMinChars: 5, folding: true, glyphMargin: true, lineDecorationsWidth: 10, stickyScroll: { enabled: settings.stickyScroll }, wordWrap: settings.wordWrap ? 'on' : 'off' });
  }, [mobile, settings]);

  useEffect(() => {
    editorRef.current?.updateOptions({ readOnly: !canEdit, readOnlyMessage: { value: 'Modalità solo visione: il docente sta scrivendo il codice' } });
  }, [canEdit]);

  useEffect(() => {
    if (active) {
      const m = ws.getModel(active);
      const sel = editorRef.current?.getSelection();
      if (m && sel) ide.setCursor({ line: sel.positionLineNumber, column: sel.positionColumn, selected: 0 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  return (
    <div className="flex h-full min-w-0 flex-col bg-ide-bg">
      {tabs.length > 0 && <TabBar />}
      {active && <Breadcrumbs path={active} />}
      <div className="relative min-h-0 flex-1">
        <div ref={host} className={`absolute inset-0 ${active ? '' : 'invisible'}`} data-testid="editor" />
        {!active && <Welcome />}
      </div>
    </div>
  );
}

function TabBar() {
  const ide = useIde();
  const { ws } = ide;
  const tabs = useWs((s) => s.tabs);
  const active = useWs((s) => s.active);
  const dirty = useWs((s) => s.dirty);
  const previewTab = useWs((s) => s.previewTab);
  const peers = useWs((s) => s.peers);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    barRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [active]);

  const others = (p: string) => peers.filter((x) => x.file === p && x.clientId !== ws.myClientId);
  const canPreview = active && ['web', 'markdown'].includes(runKindFor(active));

  return (
    <div className="flex h-9 shrink-0 items-stretch border-b border-ide-border bg-ide-side">
      <div ref={barRef} role="tablist" className="flex min-w-0 flex-1 overflow-x-auto [scrollbar-width:none]">
        {tabs.map((t) => {
          const isActive = t === active;
          const name = t.split('/').pop()!;
          const dup = tabs.filter((x) => x.split('/').pop() === name).length > 1;
          return (
            <div
              key={t}
              role="tab"
              aria-selected={isActive}
              title={t}
              draggable
              onDragStart={() => setDrag(t)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => { if (drag) ws.moveTab(drag, t); setDrag(null); }}
              onMouseDown={(e) => { if (e.button === 1) { e.preventDefault(); ws.close(t); } }}
              onClick={() => ws.open(t)}
              onDoubleClick={() => ws.pin(t)}
              onContextMenu={(e) => {
                e.preventDefault();
                setMenu({ x: e.clientX, y: e.clientY, items: [
                  { label: 'Chiudi', keys: 'Alt+W', onClick: () => ws.close(t) },
                  { label: 'Chiudi le altre', onClick: () => ws.closeOthers(t) },
                  { label: 'Chiudi tutte', onClick: () => ws.closeAll() },
                  { separator: true },
                  { label: 'Copia percorso', onClick: () => { void navigator.clipboard.writeText(t); toast('Percorso copiato'); } },
                  ...(isRunnable(t) ? [{ label: 'Esegui questo file', onClick: () => ide.run(t) }] : []),
                ] });
              }}
              className={`group relative flex min-w-0 max-w-56 shrink-0 cursor-pointer items-center gap-1.5 border-r border-ide-border pl-3 pr-1.5 text-[13px] ${
                isActive ? 'bg-ide-bg text-ide-fg' : 'text-ide-muted hover:bg-ide-hover'
              }`}
            >
              {isActive && <span className="absolute inset-x-0 top-0 h-0.5 bg-ide-accent" />}
              <FileIcon path={t} className="size-3.5" />
              <span className={`truncate ${previewTab === t ? 'italic' : ''}`}>{name}</span>
              {dup && <span className="truncate text-[11px] text-ide-dim">{t.split('/').slice(-2, -1)[0] ?? ''}</span>}
              {others(t).map((p) => <span key={p.clientId} className="size-2 shrink-0 rounded-full" style={{ background: p.color }} title={`${p.name} è qui`} />)}
              <button
                aria-label={`Chiudi ${name}`}
                onClick={(e) => { e.stopPropagation(); ws.close(t); }}
                className="ml-0.5 flex size-5 shrink-0 items-center justify-center rounded hover:bg-ide-active"
              >
                {dirty.has(t) ? (
                  <>
                    <Circle className="size-2.5 fill-current group-hover:hidden" />
                    <X className="hidden size-3.5 group-hover:block" />
                  </>
                ) : (
                  <X className={`size-3.5 ${isActive ? '' : 'opacity-0 group-hover:opacity-100'}`} />
                )}
              </button>
            </div>
          );
        })}
      </div>
      <div className="flex shrink-0 items-center gap-0.5 px-1.5">
        {active && isRunnable(active) && !['web', 'markdown'].includes(runKindFor(active)) && (
          ide.running
            ? <IconButton title="Interrompi (Shift+F5)" onClick={ide.stop}><Square className="size-3.5 fill-ide-err text-ide-err" /></IconButton>
            : <IconButton title="Esegui questo file" onClick={() => ide.run(active)}><Play className="size-4 fill-ide-ok text-ide-ok" /></IconButton>
        )}
        {canPreview && <IconButton title="Anteprima (Ctrl+Shift+V)" active={ide.previewOpen} onClick={() => ide.togglePreview()}>{runKindFor(active!) === 'web' ? <Columns2 className="size-4" /> : <Eye className="size-4" />}</IconButton>}
        <IconButton title="Formatta documento (Shift+Alt+F)" onClick={() => void ide.format()}><Sparkles className="size-4" /></IconButton>
        <IconButton title="Altre azioni" onClick={(e) => {
          const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
          setMenu({ x: r.left, y: r.bottom + 4, items: [
            { label: 'Chiudi tutte le schede', onClick: () => ws.closeAll() },
            { label: 'Vai alla riga…', keys: 'Ctrl+G', onClick: () => ide.openPalette('line') },
            { label: 'Tavolozza comandi…', keys: 'Ctrl+Shift+P', onClick: () => ide.openPalette('commands') },
          ] });
        }}><MoreHorizontal className="size-4" /></IconButton>
      </div>
      <ContextMenu menu={menu} onClose={() => setMenu(null)} />
    </div>
  );
}

function Breadcrumbs({ path }: { path: string }) {
  const parts = path.split('/');
  return (
    <div className="flex h-6 shrink-0 items-center gap-0.5 overflow-hidden bg-ide-bg px-3 text-xs text-ide-muted">
      {parts.map((p, i) => (
        <span key={i} className="flex items-center gap-0.5">
          {i > 0 && <ChevronRight className="size-3 text-ide-dim" />}
          {i === parts.length - 1 && <FileIcon path={path} className="size-3.5" />}
          <span className={i === parts.length - 1 ? 'text-ide-fg' : ''}>{p}</span>
        </span>
      ))}
    </div>
  );
}

function Welcome() {
  const ide = useIde();
  const name = useWs((s) => s.name);
  const entry = useWs((s) => s.entry);
  const paths = useWs((s) => s.paths);
  const row = (icon: ReactNode, label: string, keys: string | null, onClick: () => void) => (
    <button onClick={onClick} className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm text-ide-muted hover:bg-ide-hover hover:text-ide-fg">
      <span className="text-ide-accent">{icon}</span>
      <span className="flex-1">{label}</span>
      {keys && <Kbd>{keys}</Kbd>}
    </button>
  );
  return (
    <div className="absolute inset-0 flex items-center justify-center overflow-auto p-6">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl bg-ide-accent/15 text-2xl font-black text-ide-accent">{'{ }'}</div>
          <h2 className="text-lg font-semibold">{name}</h2>
          <p className="text-sm text-ide-dim">{paths.length} file · nessuna scheda aperta</p>
        </div>
        <div className="space-y-0.5">
          {entry && row(<FolderOpen className="size-4" />, `Apri ${entry}`, null, () => ide.ws.open(entry))}
          {row(<Search className="size-4" />, 'Vai al file…', 'Ctrl+P', () => ide.openPalette('files'))}
          {row(<CmdIcon className="size-4" />, 'Tutti i comandi…', 'Ctrl+Shift+P', () => ide.openPalette('commands'))}
          {row(<FilePlus2 className="size-4" />, 'Nuovo file', 'Alt+N', () => ide.exec('file.new'))}
          {entry && row(<Play className="size-4" />, 'Esegui il progetto', 'Ctrl+Invio', () => ide.run())}
        </div>
      </div>
    </div>
  );
}
