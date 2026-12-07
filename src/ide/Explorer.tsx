import { useCallback, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { ChevronRight, Copy, Download, FilePlus2, FolderPlus, Pencil, Play, Star, Trash2, Upload, ChevronsDownUp, RefreshCw, FolderInput } from 'lucide-react';
import { useIde, useWs } from './context';
import { FileIcon, FolderIcon } from './FileIcon';
import { ContextMenu, type MenuState } from './ContextMenu';
import { IconButton } from '../components/ui';
import { useDialog } from '../components/dialogs';
import { isRunnable } from '../lib/languages';
import { download, readDropped, zipFiles } from '../lib/share';
import { toast } from '../lib/toast';

interface Node { name: string; path: string; dir: boolean; children: Node[] }

function buildTree(paths: string[], dirs: string[]): Node[] {
  const root: Node = { name: '', path: '', dir: true, children: [] };
  const ensureDir = (path: string) => {
    let cur = root;
    let acc = '';
    for (const seg of path.split('/')) {
      acc = acc ? `${acc}/${seg}` : seg;
      let next = cur.children.find((c) => c.dir && c.name === seg);
      if (!next) {
        next = { name: seg, path: acc, dir: true, children: [] };
        cur.children.push(next);
      }
      cur = next;
    }
    return cur;
  };
  dirs.forEach(ensureDir);
  for (const p of paths) {
    const i = p.lastIndexOf('/');
    const parent = i >= 0 ? ensureDir(p.slice(0, i)) : root;
    parent.children.push({ name: p.slice(i + 1), path: p, dir: false, children: [] });
  }
  const sort = (n: Node) => {
    n.children.sort((a, b) => (a.dir === b.dir ? a.name.localeCompare(b.name, undefined, { numeric: true }) : a.dir ? -1 : 1));
    n.children.forEach(sort);
  };
  sort(root);
  return root.children;
}

type Editing = { kind: 'file' | 'folder'; parent: string } | { kind: 'rename'; path: string } | null;

export default function Explorer() {
  const { ws, run } = useIde();
  const paths = useWs((s) => s.paths);
  const dirs = useWs((s) => s.dirs);
  const active = useWs((s) => s.active);
  const dirty = useWs((s) => s.dirty);
  const entry = useWs((s) => s.entry);
  const name = useWs((s) => s.name);
  const disk = useWs((s) => s.disk);
  const canEdit = useWs((s) => s.canEdit);
  const dialog = useDialog();
  const tree = useMemo(() => buildTree(paths, dirs), [paths, dirs]);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(dirs.concat(paths.map((p) => p.split('/').slice(0, -1).join('/')).filter(Boolean))));
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing>(null);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const uploadDirRef = useRef<HTMLInputElement>(null);
  const uploadTarget = useRef('');

  const toggle = (p: string, open?: boolean) =>
    setExpanded((s) => {
      const n = new Set(s);
      if (open ?? !n.has(p)) n.add(p);
      else n.delete(p);
      return n;
    });

  /** cartella in cui creare: quella selezionata o la cartella del file selezionato */
  const targetDir = () => {
    if (!selected) return '';
    if (dirs.includes(selected) || paths.some((p) => p.startsWith(selected + '/'))) return selected;
    return selected.includes('/') ? selected.slice(0, selected.lastIndexOf('/')) : '';
  };

  const startNew = (kind: 'file' | 'folder', parent = targetDir()) => {
    if (parent) toggle(parent, true);
    setEditing({ kind, parent });
  };

  const commit = async (value: string) => {
    const e = editing;
    setEditing(null);
    if (!e || !value.trim()) return;
    if (e.kind === 'rename') {
      const parent = e.path.includes('/') ? e.path.slice(0, e.path.lastIndexOf('/')) + '/' : '';
      if (await ws.rename(e.path, parent + value.trim())) setSelected(parent + value.trim());
    } else {
      const p = (e.parent ? e.parent + '/' : '') + value.trim();
      if (e.kind === 'file') {
        if (ws.createFile(p)) setSelected(p);
      } else if (ws.createDir(p)) {
        toggle(p, true);
        setSelected(p);
      }
    }
  };

  const del = async (p: string, dir: boolean) => {
    const ok = await dialog.confirm(dir ? `Eliminare la cartella "${p}" e tutto il suo contenuto?` : `Eliminare "${p}"?`, { title: 'Elimina', danger: true });
    if (ok) await ws.remove(p);
  };

  const downloadNode = (n: Node) => {
    if (!n.dir) return download(n.name, ws.content(n.path), 'text/plain');
    const files = ws.files().filter((f) => f.path.startsWith(n.path + '/')).map((f) => ({ ...f, path: f.path.slice(n.path.length + 1) }));
    download(`${n.name}.zip`, zipFiles(files) as BlobPart, 'application/zip');
  };

  const openMenu = (e: React.MouseEvent, n: Node | null) => {
    e.preventDefault();
    e.stopPropagation();
    if (n) setSelected(n.path);
    const parent = n ? (n.dir ? n.path : n.path.split('/').slice(0, -1).join('/')) : '';
    if (!canEdit) {
      if (n && !n.dir) setMenu({ x: e.clientX, y: e.clientY, items: [
        ...(isRunnable(n.path) ? [{ label: 'Esegui questo file', icon: <Play className="size-3.5" />, onClick: () => run(n.path) }] : []),
        { label: 'Scarica file', icon: <Download className="size-3.5" />, onClick: () => downloadNode(n) },
      ] });
      return;
    }
    const items: MenuState['items'] = [
      { label: 'Nuovo file…', icon: <FilePlus2 className="size-3.5" />, onClick: () => startNew('file', parent) },
      { label: 'Nuova cartella…', icon: <FolderPlus className="size-3.5" />, onClick: () => startNew('folder', parent) },
      { label: 'Carica file qui…', icon: <Upload className="size-3.5" />, onClick: () => { uploadTarget.current = parent; uploadRef.current?.click(); } },
    ];
    if (n) {
      items.push({ separator: true });
      if (!n.dir && isRunnable(n.path)) {
        items.push({ label: 'Esegui questo file', icon: <Play className="size-3.5" />, onClick: () => run(n.path) });
        items.push({ label: entry === n.path ? 'File principale ✓' : 'Imposta come file principale', icon: <Star className="size-3.5" />, disabled: entry === n.path, onClick: () => ws.setEntry(n.path) });
      }
      items.push(
        { label: 'Rinomina…', icon: <Pencil className="size-3.5" />, keys: 'F2', onClick: () => setEditing({ kind: 'rename', path: n.path }) },
        ...(!n.dir ? [{ label: 'Duplica', icon: <Copy className="size-3.5" />, onClick: () => ws.duplicate(n.path) }] : []),
        { label: 'Copia percorso', icon: <Copy className="size-3.5" />, onClick: () => { void navigator.clipboard.writeText(n.path); toast('Percorso copiato'); } },
        { label: n.dir ? 'Scarica cartella (.zip)' : 'Scarica file', icon: <Download className="size-3.5" />, onClick: () => downloadNode(n) },
        { separator: true },
        { label: 'Elimina', icon: <Trash2 className="size-3.5" />, keys: 'Canc', danger: true, onClick: () => void del(n.path, n.dir) },
      );
    }
    setMenu({ x: e.clientX, y: e.clientY, items });
  };

  // trascinamento: file interni (sposta) o dal computer (carica)
  const onDrop = async (e: DragEvent, dir: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDropTarget(null);
    const internal = e.dataTransfer.getData('application/x-codium-path');
    if (internal) {
      const name = internal.split('/').pop()!;
      const to = (dir ? dir + '/' : '') + name;
      if (to !== internal && !to.startsWith(internal + '/')) await ws.rename(internal, to);
      if (dir) toggle(dir, true);
      return;
    }
    const files = await readDropped(e.dataTransfer.items, e.dataTransfer.files);
    if (files.length) {
      ws.importFiles(files, dir);
      toast(`${files.length} file caricati`, 'ok');
    }
  };
  const dragOver = (e: DragEvent, dir: string) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = e.dataTransfer.types.includes('application/x-codium-path') ? 'move' : 'copy';
    setDropTarget(dir);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (!selected || editing) return;
    const isDir = !paths.includes(selected);
    if (e.key === 'F2') { e.preventDefault(); setEditing({ kind: 'rename', path: selected }); }
    else if (e.key === 'Delete') { e.preventDefault(); void del(selected, isDir); }
    else if (e.key === 'Enter' && !isDir) ws.open(selected);
  };

  const renderNodes = (nodes: Node[], depth: number): ReactNode => (
    <>
      {nodes.map((n) => {
        const isOpen = expanded.has(n.path);
        const pad = 8 + depth * 12;
        if (editing?.kind === 'rename' && editing.path === n.path) {
          return <InlineInput key={n.path} depth={depth} initial={n.name} dir={n.dir} onDone={commit} />;
        }
        return (
          <div key={n.path}>
            <div
              role="treeitem"
              aria-selected={selected === n.path}
              aria-expanded={n.dir ? isOpen : undefined}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData('application/x-codium-path', n.path);
                e.dataTransfer.effectAllowed = 'move';
              }}
              onDragOver={(e) => dragOver(e, n.dir ? n.path : n.path.split('/').slice(0, -1).join('/'))}
              onDragLeave={() => setDropTarget(null)}
              onDrop={(e) => void onDrop(e, n.dir ? n.path : n.path.split('/').slice(0, -1).join('/'))}
              onClick={() => {
                setSelected(n.path);
                if (n.dir) toggle(n.path);
                else ws.open(n.path, { preview: true });
              }}
              onDoubleClick={() => !n.dir && ws.pin(n.path)}
              onContextMenu={(e) => openMenu(e, n)}
              className={`group flex h-[22px] cursor-pointer items-center gap-1.5 pr-2 text-[13px] ${
                dropTarget === n.path && n.dir ? 'bg-ide-accent/20' : active === n.path ? 'bg-ide-active text-ide-fg' : selected === n.path ? 'bg-ide-hover' : 'hover:bg-ide-hover'
              }`}
              style={{ paddingLeft: pad }}
              title={n.path}
            >
              {n.dir ? (
                <>
                  <ChevronRight className={`size-3.5 shrink-0 text-ide-dim transition-transform ${isOpen ? 'rotate-90' : ''}`} />
                  <FolderIcon open={isOpen} />
                </>
              ) : (
                <>
                  <span className="w-3.5 shrink-0" />
                  <FileIcon path={n.path} />
                </>
              )}
              <span className={`truncate ${!n.dir && dirty.has(n.path) ? 'text-ide-warn' : ''}`}>{n.name}</span>
              {entry === n.path && <Star className="size-3 shrink-0 fill-ide-accent text-ide-accent" aria-label="File principale" />}
              {!n.dir && dirty.has(n.path) && <span className="ml-auto size-2 shrink-0 rounded-full bg-ide-fg/60" title="Non salvato" />}
            </div>
            {n.dir && isOpen && (
              <>
                {editing && editing.kind !== 'rename' && editing.parent === n.path && <InlineInput depth={depth + 1} dir={editing.kind === 'folder'} onDone={commit} />}
                {renderNodes(n.children, depth + 1)}
              </>
            )}
          </div>
        );
      })}
    </>
  );

  const closeMenu = useCallback(() => setMenu(null), []);
  const handleUpload = async (list: FileList | null) => {
    const files = await readDropped(null, list);
    if (files.length) {
      ws.importFiles(files, uploadTarget.current);
      toast(`${files.length} file caricati`, 'ok');
    }
  };

  return (
    <div className="flex h-full flex-col" onKeyDown={onKey}>
      <div className="flex h-9 shrink-0 items-center gap-1 pl-4 pr-2">
        <span className="flex-1 truncate text-[11px] font-semibold uppercase tracking-wider text-ide-muted" title={name}>{name}</span>
        {canEdit && (
          <>
            <IconButton title="Nuovo file (Alt+N)" onClick={() => startNew('file')}><FilePlus2 className="size-4" /></IconButton>
            <IconButton title="Nuova cartella" onClick={() => startNew('folder')}><FolderPlus className="size-4" /></IconButton>
            <IconButton title="Carica file" onClick={() => { uploadTarget.current = targetDir(); uploadRef.current?.click(); }}><Upload className="size-4" /></IconButton>
            <IconButton title="Carica cartella" onClick={() => { uploadTarget.current = targetDir(); uploadDirRef.current?.click(); }}><FolderInput className="size-4" /></IconButton>
          </>
        )}
        {disk === 'ok' && <IconButton title="Ricarica dal disco" onClick={() => void ws.reloadFromDisk()}><RefreshCw className="size-4" /></IconButton>}
        <IconButton title="Comprimi cartelle" onClick={() => setExpanded(new Set())}><ChevronsDownUp className="size-4" /></IconButton>
      </div>
      {disk === 'needs-permission' && (
        <div className="mx-3 mb-2 rounded-md border border-ide-warn/40 bg-ide-warn/10 p-2 text-xs text-ide-fg">
          Per salvare sul computer serve il permesso di accesso alla cartella.
          <button className="mt-1.5 block w-full rounded bg-ide-accent px-2 py-1 font-medium text-ide-accent-fg" onClick={() => void ws.grantDisk()}>
            Consenti accesso a “{ws.folderName}”
          </button>
        </div>
      )}
      <div
        role="tree"
        tabIndex={0}
        className={`min-h-0 flex-1 overflow-auto pb-8 outline-none ${dropTarget === '' ? 'bg-ide-accent/10' : ''}`}
        onContextMenu={(e) => openMenu(e, null)}
        onDragOver={(e) => dragOver(e, '')}
        onDragLeave={() => setDropTarget(null)}
        onDrop={(e) => void onDrop(e, '')}
        onClick={(e) => e.target === e.currentTarget && setSelected(null)}
      >
        {editing && editing.kind !== 'rename' && editing.parent === '' && <InlineInput depth={0} dir={editing.kind === 'folder'} onDone={commit} />}
        {renderNodes(tree, 0)}
        {!paths.length && !dirs.length && !editing && !canEdit && <p className="p-4 text-center text-xs text-ide-dim">In attesa dei file del docente…</p>}
        {!paths.length && !dirs.length && !editing && canEdit && (
          <div className="space-y-2 p-4 text-center text-xs text-ide-dim">
            <p>Il progetto è vuoto.</p>
            <button className="text-ide-accent hover:underline" onClick={() => startNew('file')}>Crea un file</button>
            <p>oppure trascina qui file e cartelle</p>
          </div>
        )}
      </div>
      <input ref={uploadRef} type="file" multiple hidden onChange={(e) => { void handleUpload(e.target.files); e.target.value = ''; }} />
      <input ref={uploadDirRef} type="file" hidden {...{ webkitdirectory: '' }} onChange={(e) => { void handleUpload(e.target.files); e.target.value = ''; }} />
      <ContextMenu menu={menu} onClose={closeMenu} />
    </div>
  );
}

function InlineInput({ depth, initial = '', dir, onDone }: { depth: number; initial?: string; dir: boolean; onDone: (v: string) => void }) {
  const [v, setV] = useState(initial);
  const done = useRef(false);
  const finish = (val: string) => {
    if (done.current) return;
    done.current = true;
    onDone(val);
  };
  return (
    <div className="flex h-[22px] items-center gap-1.5 pr-2" style={{ paddingLeft: 8 + depth * 12 + 14 }}>
      {dir ? <FolderIcon /> : <FileIcon path={v || 'x'} />}
      <input
        autoFocus
        value={v}
        aria-label={dir ? 'Nome della cartella' : 'Nome del file'}
        placeholder={dir ? 'nome-cartella' : 'nome.ext'}
        onChange={(e) => setV(e.target.value)}
        onFocus={(e) => {
          const dot = initial.lastIndexOf('.');
          e.target.setSelectionRange(0, dot > 0 && !dir ? dot : initial.length);
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') finish(v);
          if (e.key === 'Escape') finish('');
        }}
        onBlur={() => finish(v)}
        className="h-[20px] min-w-0 flex-1 rounded-sm border border-ide-accent bg-ide-input px-1 text-[13px] text-ide-fg outline-none"
      />
    </div>
  );
}
