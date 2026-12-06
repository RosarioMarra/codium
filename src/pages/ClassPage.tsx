import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  BookOpen, Megaphone, Users, Trophy, Settings, Plus, Copy, RefreshCw, Trash2, Eye, EyeOff, Pencil, ClipboardCheck, CheckCircle2, Circle, CircleDot, Calendar, UserPlus,
} from 'lucide-react';
import { supabase, errMsg } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import type { Announcement, ClassMember, ClassRow, Exercise, Submission } from '../lib/types';
import { getLanguage } from '../lib/languages';
import {
  Avatar, Badge, Button, Card, DIFFICULTY_COLOR, DIFFICULTY_LABEL, Empty, ErrorBox, Field, Input, Select, Spinner, Textarea, formatDate,
} from '../components/ui';
import Markdown from '../components/Markdown';

type Tab = 'exercises' | 'announcements' | 'members' | 'leaderboard' | 'settings';

export default function ClassPage() {
  const { classId } = useParams();
  const { session } = useAuth();
  const uid = session!.user.id;
  const [cls, setCls] = useState<ClassRow | null>(null);
  const [members, setMembers] = useState<ClassMember[]>([]);
  const [tab, setTab] = useState<Tab>('exercises');
  const [error, setError] = useState<string | null>(null);

  const loadClass = useCallback(async () => {
    const { data, error } = await supabase.from('classes').select('*').eq('id', classId).maybeSingle();
    if (error) return setError(errMsg(error));
    if (!data) return setError('Classe non trovata o accesso negato.');
    setCls(data as ClassRow);
    const m = await supabase.from('class_members').select('*, profiles(*)').eq('class_id', classId).order('joined_at');
    setMembers((m.data as ClassMember[]) ?? []);
  }, [classId]);

  useEffect(() => {
    void loadClass();
  }, [loadClass]);

  const isTeacher = members.some((m) => m.user_id === uid && m.role === 'teacher');

  if (error) return <div className="mx-auto max-w-3xl p-6"><ErrorBox error={error} /></div>;
  if (!cls) return <Spinner />;

  const tabs: { id: Tab; label: string; icon: typeof BookOpen; teacherOnly?: boolean }[] = [
    { id: 'exercises', label: 'Esercizi', icon: BookOpen },
    { id: 'announcements', label: 'Annunci', icon: Megaphone },
    { id: 'members', label: `Membri (${members.length})`, icon: Users },
    { id: 'leaderboard', label: 'Classifica', icon: Trophy },
    { id: 'settings', label: 'Impostazioni', icon: Settings, teacherOnly: true },
  ];

  return (
    <div>
      <div className="border-b border-zinc-800" style={{ background: `linear-gradient(135deg, ${cls.color}33, transparent 60%)` }}>
        <div className="mx-auto max-w-6xl px-6 pt-8">
          <h1 className="text-3xl font-bold">{cls.name}</h1>
          {cls.description && <p className="mt-1 max-w-2xl text-zinc-400">{cls.description}</p>}
          {isTeacher && (
            <div className="mt-3 flex items-center gap-2 text-sm text-zinc-400">
              Codice iscrizione: <code className="rounded bg-zinc-800 px-2 py-0.5 font-mono tracking-widest text-white">{cls.join_code}</code>
              <CopyBtn text={`${window.location.origin}/join/class/${cls.join_code}`} label="Copia link" />
            </div>
          )}
          <nav className="mt-6 flex gap-1 overflow-x-auto">
            {tabs.filter((t) => !t.teacherOnly || isTeacher).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-sm ${tab === id ? 'border-indigo-500 text-white' : 'border-transparent text-zinc-400 hover:text-zinc-200'}`}
              >
                <Icon className="size-4" /> {label}
              </button>
            ))}
          </nav>
        </div>
      </div>
      <div className="mx-auto max-w-6xl p-6">
        {tab === 'exercises' && <ExercisesTab classId={cls.id} isTeacher={isTeacher} />}
        {tab === 'announcements' && <AnnouncementsTab classId={cls.id} isTeacher={isTeacher} />}
        {tab === 'members' && <MembersTab cls={cls} members={members} isTeacher={isTeacher} reload={loadClass} />}
        {tab === 'leaderboard' && <LeaderboardTab classId={cls.id} />}
        {tab === 'settings' && isTeacher && <SettingsTab cls={cls} reload={loadClass} />}
      </div>
    </div>
  );
}

export function CopyBtn({ text, label = 'Copia' }: { text: string; label?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <Button
      size="sm"
      variant="ghost"
      onClick={() => {
        void navigator.clipboard.writeText(text);
        setOk(true);
        setTimeout(() => setOk(false), 1500);
      }}
    >
      <Copy className="size-3.5" /> {ok ? 'Copiato!' : label}
    </Button>
  );
}

/* ---------------------------- Esercizi ---------------------------- */
function ExercisesTab({ classId, isTeacher }: { classId: string; isTeacher: boolean }) {
  const { session } = useAuth();
  const [exercises, setExercises] = useState<Exercise[] | null>(null);
  const [best, setBest] = useState<Record<string, Pick<Submission, 'status' | 'score' | 'grade'>>>({});
  const [counts, setCounts] = useState<Record<string, number>>({});

  const load = useCallback(async () => {
    const { data } = await supabase.from('exercises').select('*').eq('class_id', classId).order('position').order('created_at');
    const list = (data as Exercise[]) ?? [];
    setExercises(list);
    if (!list.length) return;
    const ids = list.map((e) => e.id);
    const q = supabase.from('submissions').select('exercise_id, user_id, status, score, grade').in('exercise_id', ids);
    const { data: subs } = isTeacher ? await q : await q.eq('user_id', session!.user.id);
    const b: typeof best = {};
    const c: Record<string, Set<string>> = {};
    for (const s of (subs ?? []) as Submission[]) {
      (c[s.exercise_id] ??= new Set()).add(s.user_id);
      if (s.user_id !== session!.user.id) continue;
      const cur = b[s.exercise_id];
      const val = s.grade ?? s.score;
      if (!cur || val > (cur.grade ?? cur.score)) b[s.exercise_id] = s;
    }
    setBest(b);
    setCounts(Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v.size])));
  }, [classId, isTeacher, session]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggle = async (e: Exercise) => {
    await supabase.from('exercises').update({ published: !e.published }).eq('id', e.id);
    void load();
  };
  const remove = async (e: Exercise) => {
    if (!confirm(`Eliminare l'esercizio "${e.title}" e tutte le consegne?`)) return;
    await supabase.from('exercises').delete().eq('id', e.id);
    void load();
  };

  if (!exercises) return <Spinner />;
  return (
    <div className="space-y-4">
      {isTeacher && (
        <div className="flex justify-end">
          <Link to={`/classes/${classId}/exercises/new`}><Button><Plus className="size-4" /> Nuovo esercizio</Button></Link>
        </div>
      )}
      {exercises.length === 0 ? (
        <Empty icon={<BookOpen className="size-10" />} title="Nessun esercizio">
          {isTeacher ? 'Crea il primo esercizio con i casi di test per la correzione automatica.' : 'Il docente non ha ancora pubblicato esercizi.'}
        </Empty>
      ) : (
        <div className="space-y-2">
          {exercises.map((e) => {
            const b = best[e.id];
            const overdue = e.due_at && new Date(e.due_at) < new Date();
            return (
              <Card key={e.id} className="flex flex-wrap items-center gap-4 p-4">
                {!isTeacher && (
                  b?.status === 'passed' ? <CheckCircle2 className="size-5 text-emerald-400" /> : b ? <CircleDot className="size-5 text-amber-400" /> : <Circle className="size-5 text-zinc-600" />
                )}
                <div className="min-w-0 flex-1">
                  <Link to={`/exercises/${e.id}`} className="font-medium hover:text-indigo-300">{e.title}</Link>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                    <Badge color="blue">{getLanguage(e.language).label}</Badge>
                    <Badge color={DIFFICULTY_COLOR[e.difficulty]}>{DIFFICULTY_LABEL[e.difficulty]}</Badge>
                    <span className="text-zinc-500">{e.points} punti</span>
                    {e.due_at && (
                      <span className={`flex items-center gap-1 ${overdue ? 'text-red-400' : 'text-zinc-500'}`}>
                        <Calendar className="size-3" /> Scadenza {formatDate(e.due_at)}
                      </span>
                    )}
                    {!e.published && <Badge color="yellow">Bozza</Badge>}
                  </div>
                </div>
                {!isTeacher && b && <span className="text-sm text-zinc-300">{b.grade ?? b.score}/{e.points}</span>}
                {isTeacher && (
                  <div className="flex items-center gap-1">
                    <span className="mr-2 text-xs text-zinc-500">{counts[e.id] ?? 0} studenti hanno consegnato</span>
                    <Link to={`/exercises/${e.id}/submissions`}><Button size="sm" variant="secondary"><ClipboardCheck className="size-3.5" /> Consegne</Button></Link>
                    <Link to={`/exercises/${e.id}/edit`}><Button size="sm" variant="ghost" title="Modifica"><Pencil className="size-3.5" /></Button></Link>
                    <Button size="sm" variant="ghost" title={e.published ? 'Nascondi' : 'Pubblica'} onClick={() => toggle(e)}>
                      {e.published ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
                    </Button>
                    <Button size="sm" variant="ghost" title="Elimina" onClick={() => remove(e)}><Trash2 className="size-3.5 text-red-400" /></Button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ---------------------------- Annunci ---------------------------- */
function AnnouncementsTab({ classId, isTeacher }: { classId: string; isTeacher: boolean }) {
  const { session } = useAuth();
  const [items, setItems] = useState<Announcement[] | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('announcements')
      .select('*, profiles(username, full_name)')
      .eq('class_id', classId)
      .order('created_at', { ascending: false });
    setItems((data as Announcement[]) ?? []);
  }, [classId]);

  useEffect(() => {
    void load();
    const ch = supabase
      .channel(`ann:${classId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'announcements', filter: `class_id=eq.${classId}` }, () => void load())
      .subscribe();
    return () => void supabase.removeChannel(ch);
  }, [classId, load]);

  const post = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await supabase.from('announcements').insert({ class_id: classId, author_id: session!.user.id, title, body });
    setSaving(false);
    setTitle('');
    setBody('');
    void load();
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {isTeacher && (
        <Card className="p-4">
          <form onSubmit={post} className="space-y-3">
            <Input required placeholder="Titolo dell'annuncio" value={title} onChange={(e) => setTitle(e.target.value)} />
            <Textarea rows={3} placeholder="Testo (supporta Markdown)" value={body} onChange={(e) => setBody(e.target.value)} />
            <div className="flex justify-end"><Button type="submit" loading={saving}><Megaphone className="size-4" /> Pubblica</Button></div>
          </form>
        </Card>
      )}
      {!items ? <Spinner /> : items.length === 0 ? (
        <Empty icon={<Megaphone className="size-10" />} title="Nessun annuncio" />
      ) : (
        items.map((a) => (
          <Card key={a.id} className="p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-semibold">{a.title}</h3>
                <p className="text-xs text-zinc-500">{a.profiles?.full_name || a.profiles?.username} · {formatDate(a.created_at)}</p>
              </div>
              {isTeacher && (
                <Button size="sm" variant="ghost" onClick={async () => { await supabase.from('announcements').delete().eq('id', a.id); void load(); }}>
                  <Trash2 className="size-3.5 text-red-400" />
                </Button>
              )}
            </div>
            {a.body && <div className="mt-2"><Markdown>{a.body}</Markdown></div>}
          </Card>
        ))
      )}
    </div>
  );
}

/* ---------------------------- Membri ---------------------------- */
function MembersTab({ cls, members, isTeacher, reload }: { cls: ClassRow; members: ClassMember[]; isTeacher: boolean; reload: () => Promise<void> }) {
  const { session } = useAuth();
  const nav = useNavigate();
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<'student' | 'teacher'>('student');
  const [error, setError] = useState<string | null>(null);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const { error } = await supabase.rpc('add_class_member', { cid: cls.id, uname: username.trim(), r: role });
    if (error) return setError(errMsg(error));
    setUsername('');
    void reload();
  };
  const sorted = useMemo(() => [...members].sort((a, b) => (a.role === b.role ? 0 : a.role === 'teacher' ? -1 : 1)), [members]);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {isTeacher && (
        <Card className="p-4">
          <form onSubmit={add} className="flex flex-wrap items-end gap-2">
            <div className="min-w-48 flex-1"><Field label="Aggiungi per username"><Input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="mario.rossi" required /></Field></div>
            <Select value={role} onChange={(e) => setRole(e.target.value as 'student' | 'teacher')} className="w-36">
              <option value="student">Studente</option>
              <option value="teacher">Docente</option>
            </Select>
            <Button type="submit"><UserPlus className="size-4" /> Aggiungi</Button>
          </form>
          <div className="mt-2"><ErrorBox error={error} /></div>
        </Card>
      )}
      <Card className="divide-y divide-zinc-800">
        {sorted.map((m) => (
          <div key={m.user_id} className="flex items-center gap-3 px-4 py-3">
            <Avatar name={m.profiles?.full_name || m.profiles?.username || '?'} />
            <div className="flex-1">
              <p className="text-sm font-medium">{m.profiles?.full_name || m.profiles?.username}</p>
              <p className="text-xs text-zinc-500">@{m.profiles?.username}</p>
            </div>
            <Badge color={m.role === 'teacher' ? 'indigo' : 'zinc'}>{m.role === 'teacher' ? 'Docente' : 'Studente'}</Badge>
            {isTeacher && m.user_id !== cls.owner_id && (
              <>
                <Button size="sm" variant="ghost" onClick={async () => {
                  await supabase.from('class_members').update({ role: m.role === 'teacher' ? 'student' : 'teacher' }).eq('class_id', cls.id).eq('user_id', m.user_id);
                  void reload();
                }}>{m.role === 'teacher' ? 'Rendi studente' : 'Rendi docente'}</Button>
                <Button size="sm" variant="ghost" title="Rimuovi" onClick={async () => {
                  if (!confirm('Rimuovere questo membro?')) return;
                  await supabase.from('class_members').delete().eq('class_id', cls.id).eq('user_id', m.user_id);
                  void reload();
                }}><Trash2 className="size-3.5 text-red-400" /></Button>
              </>
            )}
          </div>
        ))}
      </Card>
      {cls.owner_id !== session!.user.id && (
        <div className="flex justify-end">
          <Button variant="danger" size="sm" onClick={async () => {
            if (!confirm('Vuoi davvero lasciare la classe?')) return;
            await supabase.from('class_members').delete().eq('class_id', cls.id).eq('user_id', session!.user.id);
            nav('/');
          }}>Lascia la classe</Button>
        </div>
      )}
    </div>
  );
}

/* ---------------------------- Classifica ---------------------------- */
interface LbRow { user_id: string; username: string; full_name: string | null; total_score: number; solved: number }
function LeaderboardTab({ classId }: { classId: string }) {
  const { session } = useAuth();
  const [rows, setRows] = useState<LbRow[] | null>(null);
  useEffect(() => {
    supabase.rpc('class_leaderboard', { cid: classId }).then(({ data }) => setRows((data as LbRow[]) ?? []));
  }, [classId]);
  if (!rows) return <Spinner />;
  if (!rows.length) return <Empty icon={<Trophy className="size-10" />} title="Nessuno studente in classifica" />;
  const medal = ['🥇', '🥈', '🥉'];
  return (
    <Card className="mx-auto max-w-3xl overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-zinc-900 text-left text-xs uppercase text-zinc-500">
          <tr><th className="px-4 py-2">#</th><th className="px-4 py-2">Studente</th><th className="px-4 py-2 text-right">Risolti</th><th className="px-4 py-2 text-right">Punti</th></tr>
        </thead>
        <tbody className="divide-y divide-zinc-800">
          {rows.map((r, i) => (
            <tr key={r.user_id} className={r.user_id === session!.user.id ? 'bg-indigo-500/10' : ''}>
              <td className="px-4 py-2.5 text-zinc-400">{medal[i] ?? i + 1}</td>
              <td className="px-4 py-2.5"><div className="flex items-center gap-2"><Avatar name={r.full_name || r.username} size={24} /> {r.full_name || r.username}</div></td>
              <td className="px-4 py-2.5 text-right">{r.solved}</td>
              <td className="px-4 py-2.5 text-right font-semibold">{r.total_score}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

/* ---------------------------- Impostazioni ---------------------------- */
function SettingsTab({ cls, reload }: { cls: ClassRow; reload: () => Promise<void> }) {
  const nav = useNavigate();
  const { session } = useAuth();
  const [name, setName] = useState(cls.name);
  const [description, setDescription] = useState(cls.description ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const { error } = await supabase.from('classes').update({ name, description }).eq('id', cls.id);
    setSaving(false);
    if (error) return setError(errMsg(error));
    void reload();
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Card className="p-5">
        <form onSubmit={save} className="space-y-4">
          <ErrorBox error={error} />
          <Field label="Nome"><Input value={name} onChange={(e) => setName(e.target.value)} required /></Field>
          <Field label="Descrizione"><Textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
          <Button type="submit" loading={saving}>Salva</Button>
        </form>
      </Card>
      <Card className="space-y-3 p-5">
        <h3 className="font-semibold">Codice di iscrizione</h3>
        <div className="flex items-center gap-2">
          <code className="rounded bg-zinc-800 px-3 py-1.5 font-mono text-lg tracking-widest">{cls.join_code}</code>
          <Button variant="secondary" size="sm" onClick={async () => { await supabase.rpc('regenerate_join_code', { cid: cls.id }); void reload(); }}>
            <RefreshCw className="size-3.5" /> Rigenera
          </Button>
        </div>
      </Card>
      <Card className="space-y-3 border-red-900/50 p-5">
        <h3 className="font-semibold text-red-400">Zona pericolosa</h3>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={async () => { await supabase.from('classes').update({ archived: true }).eq('id', cls.id); nav('/'); }}>Archivia classe</Button>
          {cls.owner_id === session!.user.id && (
            <Button variant="danger" onClick={async () => {
              if (!confirm('Eliminare definitivamente la classe con tutti gli esercizi e le consegne?')) return;
              await supabase.from('classes').delete().eq('id', cls.id);
              nav('/');
            }}><Trash2 className="size-4" /> Elimina classe</Button>
          )}
        </div>
      </Card>
    </div>
  );
}
