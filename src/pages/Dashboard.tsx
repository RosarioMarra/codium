import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GraduationCap, Plus, LogIn, FolderGit2, Play, Users } from 'lucide-react';
import { supabase, errMsg } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import type { ClassRow, ClassRole, Workspace } from '../lib/types';
import { getLanguage } from '../lib/languages';
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Modal, Spinner, Textarea, formatDate } from '../components/ui';

const COLORS = ['#6366f1', '#22c55e', '#f97316', '#ec4899', '#06b6d4', '#eab308', '#a855f7', '#ef4444'];

type MyClass = ClassRow & { myRole: ClassRole; members: number };

export default function Dashboard() {
  const { profile, session } = useAuth();
  const nav = useNavigate();
  const [classes, setClasses] = useState<MyClass[] | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [showJoin, setShowJoin] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    const uid = session!.user.id;
    const { data, error } = await supabase
      .from('class_members')
      .select('role, classes(*, class_members(count))')
      .eq('user_id', uid);
    if (error) return setError(errMsg(error));
    setClasses(
      (data ?? [])
        .filter((r) => r.classes)
        .map((r) => {
          const c = r.classes as unknown as ClassRow & { class_members: { count: number }[] };
          return { ...c, myRole: r.role as ClassRole, members: c.class_members?.[0]?.count ?? 0 };
        })
        .filter((c) => !c.archived),
    );
    const ws = await supabase.from('workspaces').select('*').order('updated_at', { ascending: false }).limit(6);
    setWorkspaces((ws.data as Workspace[]) ?? []);
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isTeacher = profile?.role === 'teacher';

  return (
    <div className="mx-auto max-w-6xl space-y-10 p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Ciao{profile?.full_name ? `, ${profile.full_name.split(' ')[0]}` : ''} 👋</h1>
          <p className="text-zinc-400">{isTeacher ? 'Gestisci le tue classi e gli esercizi.' : 'Continua con i tuoi esercizi e progetti.'}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setShowJoin(true)}><LogIn className="size-4" /> Unisciti a una classe</Button>
          {isTeacher && <Button onClick={() => setShowCreate(true)}><Plus className="size-4" /> Nuova classe</Button>}
        </div>
      </div>

      <ErrorBox error={error} />

      <section>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold"><GraduationCap className="size-5 text-indigo-400" /> Le mie classi</h2>
        {classes === null ? (
          <Spinner />
        ) : classes.length === 0 ? (
          <Empty icon={<GraduationCap className="size-10" />} title="Nessuna classe">
            {isTeacher ? 'Crea la tua prima classe e condividi il codice di iscrizione.' : 'Chiedi al tuo docente il codice della classe.'}
          </Empty>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {classes.map((c) => (
              <Link key={c.id} to={`/classes/${c.id}`} className="group">
                <Card className="overflow-hidden transition group-hover:border-zinc-600">
                  <div className="h-2" style={{ background: c.color }} />
                  <div className="space-y-2 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-semibold">{c.name}</h3>
                      <Badge color={c.myRole === 'teacher' ? 'indigo' : 'zinc'}>{c.myRole === 'teacher' ? 'Docente' : 'Studente'}</Badge>
                    </div>
                    <p className="line-clamp-2 min-h-10 text-sm text-zinc-400">{c.description || '—'}</p>
                    <p className="flex items-center gap-1 text-xs text-zinc-500"><Users className="size-3.5" /> {c.members} membri</p>
                  </div>
                </Card>
              </Link>
            ))}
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
            <Link to="/workspaces" className="text-indigo-400 hover:underline">Crea un progetto</Link> per programmare insieme ad altri, oppure prova il{' '}
            <Link to="/playground" className="text-indigo-400 hover:underline">Playground</Link>.
          </Empty>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {workspaces.map((w) => (
              <Link key={w.id} to={`/workspaces/${w.id}`}>
                <Card className="p-4 transition hover:border-zinc-600">
                  <div className="flex items-center justify-between">
                    <h3 className="font-medium">{w.name}</h3>
                    <Badge color="blue">{getLanguage(w.language).label}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-zinc-500">Aggiornato {formatDate(w.updated_at)}</p>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </section>

      <Link to="/playground">
        <Card className="flex items-center gap-4 p-5 transition hover:border-zinc-600">
          <span className="flex size-10 items-center justify-center rounded-lg bg-emerald-600/20 text-emerald-400"><Play className="size-5" /></span>
          <div>
            <p className="font-semibold">Playground</p>
            <p className="text-sm text-zinc-400">Scrivi ed esegui codice al volo in uno qualsiasi dei 15 linguaggi.</p>
          </div>
        </Card>
      </Link>

      <CreateClassModal open={showCreate} onClose={() => setShowCreate(false)} onCreated={(id) => nav(`/classes/${id}`)} />
      <JoinClassModal open={showJoin} onClose={() => setShowJoin(false)} onJoined={(id) => nav(`/classes/${id}`)} />
    </div>
  );
}

function CreateClassModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const { session } = useAuth();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState(COLORS[0]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const { data, error } = await supabase
      .from('classes')
      .insert({ name, description, color, owner_id: session!.user.id })
      .select('id')
      .single();
    setLoading(false);
    if (error) return setError(errMsg(error));
    onCreated(data.id);
  };

  return (
    <Modal open={open} onClose={onClose} title="Nuova classe">
      <form onSubmit={submit} className="space-y-4">
        <ErrorBox error={error} />
        <Field label="Nome"><Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Informatica 3A" /></Field>
        <Field label="Descrizione"><Textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        <Field label="Colore">
          <div className="flex gap-2">
            {COLORS.map((c) => (
              <button type="button" key={c} onClick={() => setColor(c)} className={`size-7 rounded-full ${color === c ? 'ring-2 ring-white ring-offset-2 ring-offset-zinc-900' : ''}`} style={{ background: c }} />
            ))}
          </div>
        </Field>
        <Button type="submit" loading={loading} className="w-full">Crea classe</Button>
      </form>
    </Modal>
  );
}

function JoinClassModal({ open, onClose, onJoined }: { open: boolean; onClose: () => void; onJoined: (id: string) => void }) {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const { data, error } = await supabase.rpc('join_class', { code });
    setLoading(false);
    if (error) return setError(errMsg(error));
    onJoined(data as string);
  };
  return (
    <Modal open={open} onClose={onClose} title="Unisciti a una classe">
      <form onSubmit={submit} className="space-y-4">
        <ErrorBox error={error} />
        <Field label="Codice classe" hint="Il codice di 8 caratteri fornito dal docente.">
          <Input required value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="AB12CD34" className="font-mono tracking-widest" />
        </Field>
        <Button type="submit" loading={loading} className="w-full">Unisciti</Button>
      </form>
    </Modal>
  );
}
