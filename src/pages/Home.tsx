import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FolderOpen, Upload, Link2, Radio, Search, MoreHorizontal, Pencil, Copy, Download, Trash2, HardDrive, Sparkles, Moon, Sun, Zap, ShieldCheck, Users, Cpu } from 'lucide-react';
import { LANGUAGES, getLanguage, languageFromPath } from '../lib/languages';
import { TEMPLATES, type TemplateFile } from '../lib/templates';
import { createProject, deleteProject, duplicateProject, loadProject, saveProject, updateMeta, useProjects, type ProjectMeta } from '../lib/projects';
import { canOpenFolder, pickFolder, readFolder, saveHandle } from '../lib/localfs';
import { download, readDropped, zipFiles } from '../lib/share';
import { setSettings, useSettings } from '../lib/settings';
import { remoteConfigured } from '../lib/runners';
import { getAula } from '../lib/aula';
import { toast } from '../lib/toast';
import { useDialog } from '../components/dialogs';
import { Button, Input, timeAgo } from '../components/ui';
import { ContextMenu, type MenuState } from '../ide/ContextMenu';

/** Indovina il linguaggio principale da un insieme di file. */
export function guessLanguage(files: TemplateFile[]): string {
  if (files.some((f) => /(^|\/)index\.html?$/i.test(f.path))) return 'web';
  const count = new Map<string, number>();
  for (const f of files) {
    const l = languageFromPath(f.path);
    if (l && l.id !== 'markdown') count.set(l.id, (count.get(l.id) ?? 0) + 1);
  }
  return [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'markdown';
}

export default function Home() {
  const navigate = useNavigate();
  const projects = useProjects();
  const dialog = useDialog();
  const settings = useSettings();
  const [q, setQ] = useState('');
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [dragging, setDragging] = useState(false);
  const aula = getAula();
  const fileRef = useRef<HTMLInputElement>(null);
  const dirRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.title = 'Codium — IDE online';
  }, []);

  const list = useMemo(
    () => [...projects].filter((p) => p.name.toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [projects, q],
  );

  const newFromLanguage = async (id: string) => {
    const l = getLanguage(id);
    const n = projects.filter((p) => p.language === id).length + 1;
    const pid = await createProject({ name: `${l.label} ${n}`, language: id });
    navigate(`/p/${pid}`);
  };

  const importFiles = async (files: TemplateFile[], name: string) => {
    if (!files.length) return toast('Nessun file di testo trovato', 'err');
    const pid = await createProject({ name, language: guessLanguage(files), files });
    toast(`Importati ${files.length} file`, 'ok');
    navigate(`/p/${pid}`);
  };

  const openFolder = async () => {
    try {
      const h = await pickFolder();
      const { files, dirs, skipped } = await readFolder(h);
      const pid = await createProject({ name: h.name, language: guessLanguage(files), files, dirs, kind: 'disk' });
      await saveHandle(pid, h);
      await saveProject(pid, { ...(await loadProject(pid))!, saved: Object.fromEntries(files.map((f) => [f.path, f.content])) });
      if (skipped) toast(`${skipped} file binari o troppo grandi ignorati`);
      navigate(`/p/${pid}`);
    } catch (ex) {
      if ((ex as Error).name !== 'AbortError') toast(`Impossibile aprire la cartella: ${(ex as Error).message}`, 'err');
    }
  };

  const openLink = async () => {
    const v = await dialog.prompt('Incolla un link di condivisione o di una lezione:', '', 'Apri link');
    if (!v) return;
    const m = /#\/(s|live)\/([\w-]+)/.exec(v.trim());
    if (m) navigate(`/${m[1]}/${m[2]}`);
    else if (/^[\w-]{4,40}$/.test(v.trim())) navigate(`/live/${v.trim()}`);
    else toast('Link non riconosciuto', 'err');
  };

  const projectMenu = (e: React.MouseEvent, p: ProjectMeta) => {
    e.preventDefault();
    e.stopPropagation();
    setMenu({ x: e.clientX, y: e.clientY, items: [
      { label: 'Apri', onClick: () => navigate(`/p/${p.id}`) },
      { label: 'Rinomina…', icon: <Pencil className="size-3.5" />, onClick: async () => { const n = await dialog.prompt('Nome del progetto:', p.name, 'Rinomina'); if (n?.trim()) updateMeta(p.id, { name: n.trim() }); } },
      { label: 'Duplica', icon: <Copy className="size-3.5" />, onClick: async () => { await duplicateProject(p.id); toast('Progetto duplicato', 'ok'); } },
      { label: 'Scarica (.zip)', icon: <Download className="size-3.5" />, onClick: async () => { const d = await loadProject(p.id); if (d) download(`${p.name}.zip`, zipFiles(d.files, p.name) as BlobPart, 'application/zip'); } },
      { separator: true },
      { label: p.kind === 'disk' ? 'Rimuovi dall’elenco' : 'Elimina', icon: <Trash2 className="size-3.5" />, danger: true, onClick: async () => {
        const ok = await dialog.confirm(p.kind === 'disk' ? `Rimuovere "${p.name}" dall’elenco? I file sul computer non vengono toccati.` : `Eliminare definitivamente "${p.name}"?`, { title: 'Elimina progetto', danger: true });
        if (ok) await deleteProject(p.id);
      } },
    ] });
  };

  return (
    <div
      className="h-full overflow-auto bg-ide-bg"
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDragging(true); } }}
      onDragLeave={(e) => { if (e.relatedTarget === null) setDragging(false); }}
      onDrop={async (e) => {
        e.preventDefault();
        setDragging(false);
        const items = e.dataTransfer.items;
        const first = items?.[0]?.webkitGetAsEntry?.();
        const files = await readDropped(items, e.dataTransfer.files);
        await importFiles(files, first?.isDirectory ? first.name : 'Progetto importato');
      }}
    >
      <header className="sticky top-0 z-10 border-b border-ide-border bg-ide-bg/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-6">
          <span className="flex size-8 items-center justify-center rounded-lg bg-ide-accent text-sm font-black text-ide-accent-fg">{'{}'}</span>
          <span className="text-lg font-bold tracking-tight">Codium</span>
          <span className="hidden text-sm text-ide-dim sm:inline">IDE nel browser</span>
          <div className="ml-auto flex items-center gap-2">
            <button
              className="flex size-8 items-center justify-center rounded-md text-ide-muted hover:bg-ide-hover"
              title="Cambia tema"
              aria-label="Cambia tema"
              onClick={() => setSettings({ theme: settings.theme === 'light' ? 'dark' : 'light' })}
            >
              {settings.theme === 'light' ? <Moon className="size-4" /> : <Sun className="size-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-12 px-6 py-10">
        <section className="space-y-5">
          <div>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Cosa vuoi programmare oggi?</h1>
            <p className="mt-2 max-w-2xl text-ide-muted">
              Scegli un linguaggio e inizia subito. Il codice resta sul tuo computer: Python, JavaScript, TypeScript, SQL e siti web girano direttamente nel browser.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canOpenFolder && <Button onClick={() => void openFolder()}><FolderOpen className="size-4" /> Apri cartella del computer</Button>}
            <Button variant="secondary" onClick={() => fileRef.current?.click()}><Upload className="size-4" /> Importa file o .zip</Button>
            <Button variant="secondary" onClick={() => dirRef.current?.click()}><FolderOpen className="size-4" /> Importa cartella</Button>
            <Button variant="secondary" onClick={() => void openLink()}><Link2 className="size-4" /> Apri link</Button>
          </div>
          <JoinBox prominent={aula.aula} />
          <input ref={fileRef} type="file" multiple hidden onChange={async (e) => { const f = await readDropped(null, e.target.files); e.target.value = ''; await importFiles(f, f.length === 1 ? f[0].path.split('/').pop()! : 'Progetto importato'); }} />
          <input ref={dirRef} type="file" hidden {...{ webkitdirectory: '' }} onChange={async (e) => { const name = (e.target.files?.[0] as File & { webkitRelativePath?: string })?.webkitRelativePath?.split('/')[0] ?? 'Cartella'; const f = await readDropped(null, e.target.files); e.target.value = ''; await importFiles(f, name); }} />
        </section>

        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-ide-muted">Nuovo progetto</h2>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            {LANGUAGES.map((l) => {
              const needsServer = l.run === 'remote' && !remoteConfigured;
              return (
                <button
                  key={l.id}
                  onClick={() => void newFromLanguage(l.id)}
                  className="group flex flex-col items-start gap-2 rounded-xl border border-ide-border bg-ide-side p-3 text-left transition hover:-translate-y-0.5 hover:border-ide-accent/60 hover:shadow-lg"
                  title={l.description}
                >
                  <span className="flex size-9 items-center justify-center rounded-lg font-mono text-xs font-bold text-white" style={{ background: l.color }}>{l.short}</span>
                  <span className="text-sm font-semibold">{l.label}</span>
                  <span className="line-clamp-2 text-[11px] leading-snug text-ide-dim">{needsServer ? 'Editor completo · esecuzione con server' : l.description}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section>
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-ide-muted"><Sparkles className="size-4" /> Modelli</h2>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {TEMPLATES.map((t) => {
              const l = getLanguage(t.language);
              return (
                <button
                  key={t.id}
                  onClick={async () => navigate(`/p/${await createProject({ name: t.name, language: t.language, files: t.files, entry: t.entry })}`)}
                  className="flex items-center gap-3 rounded-xl border border-ide-border bg-ide-side p-3 text-left transition hover:border-ide-accent/60"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold text-white" style={{ background: l.color }}>{l.short}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{t.name}</span>
                    <span className="block truncate text-xs text-ide-dim">{t.description} · {t.files.length} file</span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section>
          <div className="mb-3 flex items-center gap-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-ide-muted">I tuoi progetti</h2>
            {projects.length > 4 && (
              <div className="relative ml-auto w-64">
                <Search className="absolute top-2 left-2.5 size-4 text-ide-dim" />
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cerca progetti" className="pl-8" aria-label="Cerca progetti" />
              </div>
            )}
          </div>
          {!projects.length ? (
            <div className="rounded-xl border border-dashed border-ide-border p-10 text-center text-sm text-ide-dim">
              Nessun progetto ancora. Scegli un linguaggio qui sopra oppure trascina qui una cartella.
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-ide-border">
              {list.map((p) => {
                const l = getLanguage(p.language);
                return (
                  <div
                    key={p.id}
                    role="link"
                    tabIndex={0}
                    onClick={() => navigate(`/p/${p.id}`)}
                    onKeyDown={(e) => e.key === 'Enter' && navigate(`/p/${p.id}`)}
                    onContextMenu={(e) => projectMenu(e, p)}
                    className="group flex cursor-pointer items-center gap-3 border-b border-ide-border bg-ide-side px-4 py-2.5 last:border-b-0 hover:bg-ide-hover"
                  >
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-md font-mono text-[10px] font-bold text-white" style={{ background: l.color }}>{l.short}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium">{p.name}</span>
                        {p.kind === 'disk' && <span className="flex items-center gap-1 rounded bg-ide-active px-1.5 text-[10px] text-ide-muted"><HardDrive className="size-3" /> cartella</span>}
                        {p.live && <span className="rounded bg-ide-ok/20 px-1.5 text-[10px] text-ide-ok">live</span>}
                      </div>
                      <div className="text-xs text-ide-dim">{l.label} · modificato {timeAgo(p.updatedAt)}</div>
                    </div>
                    <button aria-label={`Azioni per ${p.name}`} onClick={(e) => projectMenu(e, p)} className="flex size-7 items-center justify-center rounded-md text-ide-dim opacity-0 hover:bg-ide-active hover:text-ide-fg group-hover:opacity-100 focus:opacity-100">
                      <MoreHorizontal className="size-4" />
                    </button>
                  </div>
                );
              })}
              {!list.length && <div className="p-4 text-sm text-ide-dim">Nessun progetto corrisponde alla ricerca.</div>}
            </div>
          )}
        </section>

        <section className="grid gap-4 border-t border-ide-border pt-8 text-sm sm:grid-cols-2 lg:grid-cols-4">
          {[
            [Zap, 'Esecuzione istantanea', 'Python, JS/TS e SQL girano nel browser con WebAssembly, con input interattivo.'],
            [ShieldCheck, 'Tutto in locale', 'Nessun account e nessun database: i progetti restano nel browser o nelle tue cartelle.'],
            [Users, 'Collaborazione live', 'Cursori, modifiche e chat in tempo reale con un link.'],
            [Cpu, 'Editor completo', 'IntelliSense, Emmet, ricerca globale, anteprima live, formattazione e temi.'],
          ].map(([Icon, title, text]) => {
            const I = Icon as typeof Zap;
            return (
              <div key={title as string} className="space-y-1">
                <I className="size-5 text-ide-accent" />
                <div className="font-semibold">{title as string}</div>
                <p className="text-ide-dim">{text as string}</p>
              </div>
            );
          })}
        </section>
      </main>

      {dragging && (
        <div className="pointer-events-none fixed inset-4 z-50 flex items-center justify-center rounded-2xl border-2 border-dashed border-ide-accent bg-ide-accent/10 text-lg font-semibold text-ide-accent backdrop-blur-sm">
          Rilascia file, cartelle o uno .zip per creare un progetto
        </div>
      )}
      <ContextMenu menu={menu} onClose={() => setMenu(null)} />
    </div>
  );
}

/** Riquadro "Entra in una lezione" con codice. */
function JoinBox({ prominent }: { prominent: boolean }) {
  const navigate = useNavigate();
  const settings = useSettings();
  const [code, setCode] = useState('');
  const [name, setName] = useState(settings.userName);
  const ok = /^\d{6}$/.test(code.trim()) && name.trim();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!ok) return;
        setSettings({ userName: name.trim() });
        navigate(`/live/${code.trim()}`);
      }}
      className={`flex flex-wrap items-end gap-2 rounded-xl border p-3 ${prominent ? 'border-ide-accent/60 bg-ide-accent/10' : 'border-ide-border bg-ide-side'}`}
    >
      <div className="mr-2 flex items-center gap-2 self-center text-sm font-semibold">
        <Radio className="size-4 text-ide-accent" /> Entra in una lezione
      </div>
      <label className="space-y-1">
        <span className="block text-[11px] text-ide-muted">Il tuo nome</span>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome e cognome" className="w-48" aria-label="Il tuo nome" />
      </label>
      <label className="space-y-1">
        <span className="block text-[11px] text-ide-muted">Codice</span>
        <Input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" placeholder="123456" className="w-32 font-mono tracking-widest" aria-label="Codice della lezione" />
      </label>
      <Button type="submit" disabled={!ok}>Entra</Button>
    </form>
  );
}
