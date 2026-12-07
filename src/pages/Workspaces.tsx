import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FolderGit2, Plus, Download, Radio } from 'lucide-react';
import { now, uid, update, useData } from '../lib/store';
import { importPackage } from '../lib/share';
import { getLanguage } from '../lib/languages';
import { Badge, Button, Card, Empty, Field, Input, Modal, Textarea, formatDate } from '../components/ui';
import { ImportModal, useDialog } from '../components/dialogs';
import LanguageSelect from '../components/LanguageSelect';

export default function Workspaces() {
  const all = useData((d) => d.workspaces);
  const list = useMemo(() => [...all].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [all]);
  const nav = useNavigate();
  const dlg = useDialog();
  const [showNew, setShowNew] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showJoin, setShowJoin] = useState(false);

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Progetti</h1>
          <p className="text-zinc-400">Spazi di lavoro su più file, con sessioni di editing collaborativo in tempo reale.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setShowJoin(true)}><Radio className="size-4" /> Entra in una sessione</Button>
          <Button variant="secondary" onClick={() => setShowImport(true)}><Download className="size-4" /> Importa</Button>
          <Button onClick={() => setShowNew(true)}><Plus className="size-4" /> Nuovo progetto</Button>
        </div>
      </div>
      {list.length === 0 ? (
        <Empty icon={<FolderGit2 className="size-10" />} title="Nessun progetto">Crea un progetto per lavorare su più file, da solo o in gruppo.</Empty>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((w) => (
            <Link key={w.id} to={`/workspaces/${w.id}`}>
              <Card className="h-full space-y-2 p-4 transition hover:border-zinc-600">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold">{w.name}</h3>
                  <Badge color="blue">{getLanguage(w.language).label}</Badge>
                </div>
                <p className="line-clamp-2 text-sm text-zinc-400">{w.description || '—'}</p>
                <p className="text-xs text-zinc-500">{w.files.length} file · aggiornato {formatDate(w.updatedAt)}</p>
              </Card>
            </Link>
          ))}
        </div>
      )}
      <NewWorkspaceModal open={showNew} onClose={() => setShowNew(false)} onCreated={(id) => nav(`/workspaces/${id}`)} />
      <JoinModal open={showJoin} onClose={() => setShowJoin(false)} onJoin={(id) => nav(`/workspaces/${id}`)} />
      <ImportModal
        open={showImport}
        onClose={() => setShowImport(false)}
        title="Importa un progetto"
        description="Incolla o carica un pacchetto progetto esportato da Codium."
        onImport={(text) => {
          const r = importPackage(text);
          void dlg.alert(r.message, 'Importazione completata');
          if (r.goTo) nav(r.goTo);
        }}
      />
    </div>
  );
}

function NewWorkspaceModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [language, setLanguage] = useState('python');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const id = uid();
    const lang = getLanguage(language);
    update((d) => {
      d.workspaces.push({
        id, name: name.trim(), description, language, entry: lang.mainFile,
        files: [{ path: lang.mainFile, content: lang.template }], createdAt: now(), updatedAt: now(),
      });
    });
    setName('');
    setDescription('');
    onCreated(id);
  };
  return (
    <Modal open={open} onClose={onClose} title="Nuovo progetto">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Nome"><Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Gioco del tris" /></Field>
        <Field label="Descrizione"><Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        <Field label="Linguaggio principale"><LanguageSelect value={language} onChange={setLanguage} /></Field>
        <Button type="submit" className="w-full" disabled={!name.trim()}>Crea progetto</Button>
      </form>
    </Modal>
  );
}

/** Entra in una sessione live con il codice ricevuto: il progetto arriva dagli altri partecipanti. */
function JoinModal({ open, onClose, onJoin }: { open: boolean; onClose: () => void; onJoin: (id: string) => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const id = code.trim().toLowerCase();
    if (!/^[0-9a-f-]{36}$/.test(id)) return setError('Codice sessione non valido.');
    update((d) => {
      if (!d.workspaces.some((w) => w.id === id)) {
        d.workspaces.push({ id, name: 'Sessione condivisa', description: '', language: 'python', entry: null, files: [], createdAt: now(), updatedAt: now() });
      }
    });
    setCode('');
    setError(null);
    onJoin(id);
  };
  return (
    <Modal open={open} onClose={onClose} title="Entra in una sessione live">
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-zinc-400">Incolla il codice sessione che ti ha mandato chi ha aperto il progetto. I file arrivano appena siete connessi.</p>
        {error && <p className="text-sm text-red-400">{error}</p>}
        <Input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="es. 3f2a…" className="font-mono" />
        <Button type="submit" className="w-full">Entra</Button>
      </form>
    </Modal>
  );
}
