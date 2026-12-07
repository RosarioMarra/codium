import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GraduationCap, Plus, Download, FolderGit2, Play, BookOpen, Sparkles } from 'lucide-react';
import { now, uid, update, useData } from '../lib/store';
import { importPackage } from '../lib/share';
import { loadDemo } from '../lib/demo';
import { getLanguage } from '../lib/languages';
import { Badge, Button, Card, Empty, Field, Input, Modal, Textarea, formatDate } from '../components/ui';
import { ImportModal, useDialog } from '../components/dialogs';

export const CLASS_COLORS = ['#6366f1', '#22c55e', '#f97316', '#ec4899', '#06b6d4', '#eab308', '#a855f7', '#ef4444'];

export default function Dashboard() {
  const profile = useData((d) => d.profile)!;
  const allClasses = useData((d) => d.classes);
  const exercises = useData((d) => d.exercises);
  const allWs = useData((d) => d.workspaces);
  const nav = useNavigate();
  const dlg = useDialog();
  const [showCreate, setShowCreate] = useState(false);
  const [showImport, setShowImport] = useState(false);

  const classes = useMemo(() => allClasses.filter((c) => !c.archived), [allClasses]);
  const workspaces = useMemo(() => [...allWs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 6), [allWs]);
  const isTeacher = profile.role === 'teacher';

  return (
    <div className="mx-auto max-w-6xl space-y-10 p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Ciao, {profile.name.split(' ')[0]} 👋</h1>
          <p className="text-zinc-400">{isTeacher ? 'Gestisci le tue classi e gli esercizi.' : 'Continua con i tuoi esercizi e progetti.'}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setShowImport(true)}><Download className="size-4" /> Importa pacchetto</Button>
          {isTeacher && <Button onClick={() => setShowCreate(true)}><Plus className="size-4" /> Nuova classe</Button>}
        </div>
      </div>

      <section>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold"><GraduationCap className="size-5 text-indigo-400" /> Le mie classi</h2>
        {classes.length === 0 ? (
          <Empty icon={<GraduationCap className="size-10" />} title="Nessuna classe">
            <p>
              {isTeacher
                ? 'Crea una classe, aggiungi esercizi e condividi il pacchetto con gli studenti.'
                : 'Importa il pacchetto classe che ti ha dato il docente.'}
            </p>
            <Button className="mt-3" variant="secondary" onClick={() => nav(`/classes/${loadDemo(profile.name)}`)}>
              <Sparkles className="size-4" /> Carica una classe di esempio
            </Button>
          </Empty>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {classes.map((c) => {
              const n = exercises.filter((e) => e.classId === c.id).length;
              return (
                <Link key={c.id} to={`/classes/${c.id}`} className="group">
                  <Card className="overflow-hidden transition group-hover:border-zinc-600">
                    <div className="h-2" style={{ background: c.color }} />
                    <div className="space-y-2 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-semibold">{c.name}</h3>
                        <Badge color={c.myRole === 'teacher' ? 'indigo' : 'zinc'}>{c.myRole === 'teacher' ? 'Docente' : 'Studente'}</Badge>
                      </div>
                      <p className="line-clamp-2 min-h-10 text-sm text-zinc-400">{c.description || '—'}</p>
                      <p className="flex items-center gap-1 text-xs text-zinc-500"><BookOpen className="size-3.5" /> {n} esercizi · {c.teacherName}</p>
                    </div>
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-semibold"><FolderGit2 className="size-5 text-indigo-400" /> Progetti recenti</h2>
          <Link to="/workspaces" className="text-sm text-indigo-400 hover:underline">Tutti i progetti →</Link>
        </div>
        {workspaces.length === 0 ? (
          <Empty icon={<FolderGit2 className="size-10" />} title="Nessun progetto">
            <Link to="/workspaces" className="text-indigo-400 hover:underline">Crea un progetto</Link> per programmare su più file, anche insieme ad altri.
          </Empty>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {workspaces.map((w) => (
              <Link key={w.id} to={`/workspaces/${w.id}`}>
                <Card className="p-4 transition hover:border-zinc-600">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-medium">{w.name}</h3>
                    <Badge color="blue">{getLanguage(w.language).label}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-zinc-500">{w.files.length} file · aggiornato {formatDate(w.updatedAt)}</p>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </section>

      <Link to="/playground" className="block">
        <Card className="flex items-center gap-4 p-5 transition hover:border-zinc-600">
          <span className="flex size-10 items-center justify-center rounded-lg bg-emerald-600/20 text-emerald-400"><Play className="size-5" /></span>
          <div>
            <p className="font-semibold">Playground</p>
            <p className="text-sm text-zinc-400">Scrivi ed esegui codice al volo, senza creare un progetto.</p>
          </div>
        </Card>
      </Link>

      <CreateClassModal open={showCreate} onClose={() => setShowCreate(false)} onCreated={(id) => nav(`/classes/${id}`)} />
      <ImportModal
        open={showImport}
        onClose={() => setShowImport(false)}
        title="Importa un pacchetto"
        description="Incolla o carica un pacchetto Codium: una classe ricevuta dal docente, le consegne di uno studente, un progetto o un backup."
        onImport={(text) => {
          const r = importPackage(text);
          void dlg.alert(r.message, 'Importazione completata');
          if (r.goTo) nav(r.goTo);
        }}
      />
    </div>
  );
}

function CreateClassModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const profile = useData((d) => d.profile)!;
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState(CLASS_COLORS[0]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const id = uid();
    update((d) => {
      d.classes.push({ id, name: name.trim(), description, color, myRole: 'teacher', teacherName: profile.name, archived: false, createdAt: now(), updatedAt: now() });
    });
    setName('');
    setDescription('');
    onCreated(id);
  };

  return (
    <Modal open={open} onClose={onClose} title="Nuova classe">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Nome"><Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Informatica 3A" /></Field>
        <Field label="Descrizione"><Textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        <Field label="Colore">
          <div className="flex flex-wrap gap-2">
            {CLASS_COLORS.map((c) => (
              <button type="button" key={c} aria-label={c} onClick={() => setColor(c)} className={`size-8 rounded-full ${color === c ? 'ring-2 ring-white ring-offset-2 ring-offset-zinc-900' : ''}`} style={{ background: c }} />
            ))}
          </div>
        </Field>
        <Button type="submit" className="w-full" disabled={!name.trim()}>Crea classe</Button>
      </form>
    </Modal>
  );
}
