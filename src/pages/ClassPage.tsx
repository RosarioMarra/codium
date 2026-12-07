import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  BookOpen, Megaphone, Users, Trophy, Settings, Plus, Trash2, Eye, EyeOff, Pencil, ClipboardCheck, CheckCircle2, Circle, CircleDot, Calendar,
  Share2, Upload, Download, ArrowUp, ArrowDown,
} from 'lucide-react';
import { bestByExercise, now, uid, update, useData } from '../lib/store';
import { exportClassForStudents, exportClassForTeachers, exportMySubmissions, importPackage } from '../lib/share';
import type { ClassRow, Exercise } from '../lib/types';
import { getLanguage } from '../lib/languages';
import { Avatar, Badge, Button, Card, DIFFICULTY_COLOR, DIFFICULTY_LABEL, Empty, Field, Input, Textarea, formatDate } from '../components/ui';
import { ExportModal, ImportModal, useDialog } from '../components/dialogs';
import Markdown from '../components/Markdown';
import { CLASS_COLORS } from './Dashboard';

type Tab = 'exercises' | 'announcements' | 'share' | 'leaderboard' | 'settings';

export default function ClassPage() {
  const { classId } = useParams();
  const classes = useData((d) => d.classes);
  const cls = classes.find((c) => c.id === classId);
  const [tab, setTab] = useState<Tab>('exercises');

  if (!cls) return <div className="mx-auto max-w-3xl p-6"><Empty title="Classe non trovata">Potrebbe essere stata eliminata.</Empty></div>;
  const isTeacher = cls.myRole === 'teacher';

  const tabs: { id: Tab; label: string; icon: typeof BookOpen; teacherOnly?: boolean }[] = [
    { id: 'exercises', label: 'Esercizi', icon: BookOpen },
    { id: 'announcements', label: 'Annunci', icon: Megaphone },
    { id: 'share', label: 'Condivisione', icon: Share2 },
    { id: 'leaderboard', label: isTeacher ? 'Studenti e classifica' : 'I miei risultati', icon: isTeacher ? Users : Trophy },
    { id: 'settings', label: 'Impostazioni', icon: Settings, teacherOnly: true },
  ];

  return (
    <div>
      <div className="border-b border-zinc-800" style={{ background: `linear-gradient(135deg, ${cls.color}33, transparent 60%)` }}>
        <div className="mx-auto max-w-6xl px-6 pt-8">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-3xl font-bold">{cls.name}</h1>
            <Badge color={isTeacher ? 'indigo' : 'zinc'}>{isTeacher ? 'Docente' : 'Studente'}</Badge>
          </div>
          {cls.description && <p className="mt-1 max-w-2xl text-zinc-400">{cls.description}</p>}
          <p className="mt-1 text-xs text-zinc-500">Docente: {cls.teacherName}</p>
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
        {tab === 'exercises' && <ExercisesTab cls={cls} />}
        {tab === 'announcements' && <AnnouncementsTab cls={cls} />}
        {tab === 'share' && <ShareTab cls={cls} />}
        {tab === 'leaderboard' && <LeaderboardTab cls={cls} />}
        {tab === 'settings' && isTeacher && <SettingsTab cls={cls} />}
      </div>
    </div>
  );
}

/* ---------------------------- Esercizi ---------------------------- */
function ExercisesTab({ cls }: { cls: ClassRow }) {
  const all = useData((d) => d.exercises);
  const subs = useData((d) => d.submissions);
  const me = useData((d) => d.profile)!;
  const dlg = useDialog();
  const isTeacher = cls.myRole === 'teacher';
  const exercises = useMemo(() => all.filter((e) => e.classId === cls.id).sort((a, b) => a.position - b.position), [all, cls.id]);
  const best = useMemo(() => bestByExercise(subs, me.id), [subs, me.id]);
  const delivered = useMemo(() => {
    const m: Record<string, Set<string>> = {};
    for (const s of subs) if (s.classId === cls.id && s.studentId !== me.id) (m[s.exerciseId] ??= new Set()).add(s.studentId);
    return m;
  }, [subs, cls.id, me.id]);

  const patch = (id: string, p: Partial<Exercise>) =>
    update((d) => {
      d.exercises = d.exercises.map((e) => (e.id === id ? { ...e, ...p, updatedAt: now() } : e));
    });
  const move = (i: number, dir: -1 | 1) => {
    const a = exercises[i];
    const b = exercises[i + dir];
    if (!a || !b) return;
    update((d) => {
      d.exercises = d.exercises.map((e) => (e.id === a.id ? { ...e, position: b.position } : e.id === b.id ? { ...e, position: a.position } : e));
    });
  };
  const remove = async (e: Exercise) => {
    if (!(await dlg.confirm(`Eliminare l'esercizio "${e.title}" e tutte le consegne?`, { danger: true }))) return;
    update((d) => {
      d.exercises = d.exercises.filter((x) => x.id !== e.id);
      d.submissions = d.submissions.filter((s) => s.exerciseId !== e.id);
    });
  };

  const visible = isTeacher ? exercises : exercises.filter((e) => e.published);

  return (
    <div className="space-y-4">
      {isTeacher && (
        <div className="flex justify-end">
          <Link to={`/classes/${cls.id}/exercises/new`}><Button><Plus className="size-4" /> Nuovo esercizio</Button></Link>
        </div>
      )}
      {visible.length === 0 ? (
        <Empty icon={<BookOpen className="size-10" />} title="Nessun esercizio">
          {isTeacher ? 'Crea il primo esercizio con i casi di test per la correzione automatica.' : 'Il docente non ha ancora pubblicato esercizi. Importa un pacchetto aggiornato dalla scheda Condivisione.'}
        </Empty>
      ) : (
        <div className="space-y-2">
          {visible.map((e, i) => {
            const b = best[e.id];
            const overdue = e.dueAt && new Date(e.dueAt) < new Date();
            return (
              <Card key={e.id} className="flex flex-wrap items-center gap-4 p-4">
                {b?.status === 'passed' ? <CheckCircle2 className="size-5 text-emerald-400" /> : b ? <CircleDot className="size-5 text-amber-400" /> : <Circle className="size-5 text-zinc-600" />}
                <div className="min-w-0 flex-1">
                  <Link to={`/exercises/${e.id}`} className="font-medium hover:text-indigo-300">{e.title}</Link>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                    <Badge color="blue">{getLanguage(e.language).label}</Badge>
                    <Badge color={DIFFICULTY_COLOR[e.difficulty]}>{DIFFICULTY_LABEL[e.difficulty]}</Badge>
                    <span className="text-zinc-500">{e.points} punti · {e.tests.length} test</span>
                    {e.dueAt && (
                      <span className={`flex items-center gap-1 ${overdue ? 'text-red-400' : 'text-zinc-500'}`}>
                        <Calendar className="size-3" /> Scadenza {formatDate(e.dueAt)}
                      </span>
                    )}
                    {!e.published && <Badge color="yellow">Bozza</Badge>}
                  </div>
                </div>
                {b && <span className="text-sm text-zinc-300">{b.grade ?? b.score}/{e.points}</span>}
                {isTeacher && (
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="mr-2 text-xs text-zinc-500">{delivered[e.id]?.size ?? 0} studenti</span>
                    <Link to={`/exercises/${e.id}/submissions`}><Button size="sm" variant="secondary"><ClipboardCheck className="size-3.5" /> Consegne</Button></Link>
                    <Link to={`/exercises/${e.id}/edit`}><Button size="sm" variant="ghost" title="Modifica"><Pencil className="size-3.5" /></Button></Link>
                    <Button size="sm" variant="ghost" title="Sposta su" onClick={() => move(i, -1)} disabled={i === 0}><ArrowUp className="size-3.5" /></Button>
                    <Button size="sm" variant="ghost" title="Sposta giù" onClick={() => move(i, 1)} disabled={i === visible.length - 1}><ArrowDown className="size-3.5" /></Button>
                    <Button size="sm" variant="ghost" title={e.published ? 'Nascondi agli studenti' : 'Pubblica'} onClick={() => patch(e.id, { published: !e.published })}>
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
function AnnouncementsTab({ cls }: { cls: ClassRow }) {
  const all = useData((d) => d.announcements);
  const items = useMemo(() => all.filter((a) => a.classId === cls.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [all, cls.id]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const isTeacher = cls.myRole === 'teacher';

  const post = (e: FormEvent) => {
    e.preventDefault();
    update((d) => {
      d.announcements.push({ id: uid(), classId: cls.id, title: title.trim(), body, createdAt: now() });
    });
    setTitle('');
    setBody('');
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {isTeacher && (
        <Card className="p-4">
          <form onSubmit={post} className="space-y-3">
            <Input required placeholder="Titolo dell'annuncio" value={title} onChange={(e) => setTitle(e.target.value)} />
            <Textarea rows={3} placeholder="Testo (supporta Markdown)" value={body} onChange={(e) => setBody(e.target.value)} />
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-zinc-500">Gli studenti lo ricevono con il prossimo pacchetto classe.</p>
              <Button type="submit" disabled={!title.trim()}><Megaphone className="size-4" /> Pubblica</Button>
            </div>
          </form>
        </Card>
      )}
      {items.length === 0 ? (
        <Empty icon={<Megaphone className="size-10" />} title="Nessun annuncio" />
      ) : (
        items.map((a) => (
          <Card key={a.id} className="p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-semibold">{a.title}</h3>
                <p className="text-xs text-zinc-500">{cls.teacherName} · {formatDate(a.createdAt)}</p>
              </div>
              {isTeacher && (
                <Button size="sm" variant="ghost" title="Elimina" onClick={() => update((d) => { d.announcements = d.announcements.filter((x) => x.id !== a.id); })}>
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

/* ---------------------------- Condivisione ---------------------------- */
function ShareTab({ cls }: { cls: ClassRow }) {
  const nav = useNavigate();
  const dlg = useDialog();
  const [exp, setExp] = useState<{ title: string; description: string; text: string; filename: string } | null>(null);
  const [imp, setImp] = useState<{ title: string; description: string } | null>(null);
  const isTeacher = cls.myRole === 'teacher';
  const slug = cls.name.replace(/\W+/g, '_');

  const Step = ({ n, title, children }: { n: number; title: string; children: React.ReactNode }) => (
    <Card className="flex gap-4 p-5">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-sm font-bold">{n}</span>
      <div className="flex-1 space-y-2"><h3 className="font-semibold">{title}</h3>{children}</div>
    </Card>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <p className="text-sm text-zinc-400">
        Codium non usa server: classi e consegne si scambiano come <b>pacchetti</b> da copiare e incollare (via email, chat o registro elettronico) oppure da salvare su file.
      </p>
      {isTeacher ? (
        <>
          <Step n={1} title="Invia la classe agli studenti">
            <p className="text-sm text-zinc-400">Il pacchetto contiene esercizi pubblicati e annunci, <b>senza</b> soluzioni né test nascosti. Rimandalo ogni volta che aggiungi esercizi.</p>
            <Button onClick={() => setExp({ title: 'Pacchetto per gli studenti', description: 'Condividi questo testo con gli studenti: lo importano da Dashboard → Importa pacchetto.', text: exportClassForStudents(cls.id), filename: `${slug}_studenti.json` })}>
              <Upload className="size-4" /> Esporta pacchetto studenti
            </Button>
          </Step>
          <Step n={2} title="Raccogli le consegne">
            <p className="text-sm text-zinc-400">Ogni studente ti invia il pacchetto delle sue consegne. Importalo qui: le trovi nella revisione di ogni esercizio e nella classifica.</p>
            <Button variant="secondary" onClick={() => setImp({ title: 'Importa consegne', description: 'Incolla il pacchetto consegne ricevuto da uno studente.' })}>
              <Download className="size-4" /> Importa consegne di uno studente
            </Button>
          </Step>
          <Step n={3} title="Condividi con un collega">
            <p className="text-sm text-zinc-400">Copia completa della classe, con soluzioni e test nascosti, per un altro docente.</p>
            <Button variant="secondary" onClick={() => setExp({ title: 'Pacchetto per docenti', description: 'Contiene anche soluzioni e test nascosti: non darlo agli studenti.', text: exportClassForTeachers(cls.id), filename: `${slug}_docenti.json` })}>
              <Upload className="size-4" /> Esporta copia per docenti
            </Button>
          </Step>
        </>
      ) : (
        <>
          <Step n={1} title="Consegna i tuoi lavori al docente">
            <p className="text-sm text-zinc-400">Esporta tutte le tue consegne di questa classe e inviale al docente, che potrà valutarle.</p>
            <Button onClick={() => setExp({ title: 'Le mie consegne', description: 'Invia questo testo al docente.', text: exportMySubmissions(cls.id), filename: `${slug}_consegne.json` })}>
              <Upload className="size-4" /> Esporta le mie consegne
            </Button>
          </Step>
          <Step n={2} title="Aggiorna la classe">
            <p className="text-sm text-zinc-400">Quando il docente pubblica nuovi esercizi, importa il nuovo pacchetto classe: le tue consegne restano.</p>
            <Button variant="secondary" onClick={() => setImp({ title: 'Aggiorna la classe', description: 'Incolla il pacchetto classe aggiornato ricevuto dal docente.' })}>
              <Download className="size-4" /> Importa pacchetto aggiornato
            </Button>
          </Step>
          <Step n={3} title="Lascia la classe">
            <p className="text-sm text-zinc-400">Rimuove la classe, gli esercizi e le tue consegne da questo browser. Esporta prima le consegne se non le hai ancora inviate.</p>
            <Button variant="danger" onClick={async () => {
              if (!(await dlg.confirm(`Rimuovere "${cls.name}" da questo browser?`, { danger: true }))) return;
              update((d) => {
                d.classes = d.classes.filter((c) => c.id !== cls.id);
                d.exercises = d.exercises.filter((e) => e.classId !== cls.id);
                d.announcements = d.announcements.filter((a) => a.classId !== cls.id);
                d.submissions = d.submissions.filter((s) => s.classId !== cls.id);
              });
              nav('/');
            }}><Trash2 className="size-4" /> Lascia la classe</Button>
          </Step>
        </>
      )}
      {exp && <ExportModal open onClose={() => setExp(null)} {...exp} />}
      {imp && (
        <ImportModal
          open
          onClose={() => setImp(null)}
          {...imp}
          onImport={(text) => {
            const r = importPackage(text);
            void dlg.alert(r.message, 'Importazione completata');
            if (r.goTo && r.goTo !== `/classes/${cls.id}`) nav(r.goTo);
          }}
        />
      )}
    </div>
  );
}

/* ---------------------------- Classifica ---------------------------- */
function LeaderboardTab({ cls }: { cls: ClassRow }) {
  const subs = useData((d) => d.submissions);
  const exercises = useData((d) => d.exercises);
  const me = useData((d) => d.profile)!;
  const isTeacher = cls.myRole === 'teacher';

  const rows = useMemo(() => {
    const exIds = new Set(exercises.filter((e) => e.classId === cls.id).map((e) => e.id));
    const by: Record<string, { id: string; name: string; best: Record<string, number>; solved: Set<string>; last: string }> = {};
    for (const s of subs) {
      if (s.classId !== cls.id || !exIds.has(s.exerciseId)) continue;
      if (isTeacher && s.studentId === me.id) continue;
      const r = (by[s.studentId] ??= { id: s.studentId, name: s.studentName, best: {}, solved: new Set(), last: s.createdAt });
      r.best[s.exerciseId] = Math.max(r.best[s.exerciseId] ?? 0, s.grade ?? s.score);
      if (s.status === 'passed') r.solved.add(s.exerciseId);
      if (s.createdAt > r.last) r.last = s.createdAt;
    }
    return Object.values(by)
      .map((r) => ({ ...r, total: Object.values(r.best).reduce((a, b) => a + b, 0), solvedN: r.solved.size }))
      .sort((a, b) => b.total - a.total || b.solvedN - a.solvedN);
  }, [subs, exercises, cls.id, isTeacher, me.id]);

  if (!rows.length)
    return (
      <Empty icon={<Trophy className="size-10" />} title={isTeacher ? 'Nessuna consegna importata' : 'Nessuna consegna'}>
        {isTeacher ? 'Importa i pacchetti consegne degli studenti dalla scheda Condivisione.' : 'Risolvi e consegna un esercizio per vedere i tuoi risultati.'}
      </Empty>
    );
  const medal = ['🥇', '🥈', '🥉'];
  return (
    <Card className="mx-auto max-w-3xl overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-zinc-900 text-left text-xs uppercase text-zinc-500">
          <tr><th className="px-4 py-2">#</th><th className="px-4 py-2">Studente</th><th className="px-4 py-2 text-right">Risolti</th><th className="px-4 py-2 text-right">Punti</th><th className="hidden px-4 py-2 text-right sm:table-cell">Ultima consegna</th></tr>
        </thead>
        <tbody className="divide-y divide-zinc-800">
          {rows.map((r, i) => (
            <tr key={r.id} className={r.id === me.id ? 'bg-indigo-500/10' : ''}>
              <td className="px-4 py-2.5 text-zinc-400">{medal[i] ?? i + 1}</td>
              <td className="px-4 py-2.5"><div className="flex items-center gap-2"><Avatar name={r.name} size={24} /> {r.name}</div></td>
              <td className="px-4 py-2.5 text-right">{r.solvedN}</td>
              <td className="px-4 py-2.5 text-right font-semibold">{r.total}</td>
              <td className="hidden px-4 py-2.5 text-right text-xs text-zinc-500 sm:table-cell">{formatDate(r.last)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

/* ---------------------------- Impostazioni ---------------------------- */
function SettingsTab({ cls }: { cls: ClassRow }) {
  const nav = useNavigate();
  const dlg = useDialog();
  const [name, setName] = useState(cls.name);
  const [description, setDescription] = useState(cls.description);
  const [color, setColor] = useState(cls.color);
  const [saved, setSaved] = useState(false);

  const save = (e: FormEvent) => {
    e.preventDefault();
    update((d) => {
      d.classes = d.classes.map((c) => (c.id === cls.id ? { ...c, name: name.trim(), description, color, updatedAt: now() } : c));
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Card className="p-5">
        <form onSubmit={save} className="space-y-4">
          <Field label="Nome"><Input value={name} onChange={(e) => setName(e.target.value)} required /></Field>
          <Field label="Descrizione"><Textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
          <Field label="Colore">
            <div className="flex flex-wrap gap-2">
              {CLASS_COLORS.map((c) => (
                <button type="button" key={c} aria-label={c} onClick={() => setColor(c)} className={`size-8 rounded-full ${color === c ? 'ring-2 ring-white ring-offset-2 ring-offset-zinc-900' : ''}`} style={{ background: c }} />
              ))}
            </div>
          </Field>
          <Button type="submit">{saved ? 'Salvato!' : 'Salva'}</Button>
        </form>
      </Card>
      <Card className="space-y-3 border-red-900/50 p-5">
        <h3 className="font-semibold text-red-400">Zona pericolosa</h3>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => { update((d) => { d.classes = d.classes.map((c) => (c.id === cls.id ? { ...c, archived: true } : c)); }); nav('/'); }}>Archivia classe</Button>
          <Button variant="danger" onClick={async () => {
            if (!(await dlg.confirm('Eliminare definitivamente la classe con tutti gli esercizi e le consegne?', { danger: true }))) return;
            update((d) => {
              d.classes = d.classes.filter((c) => c.id !== cls.id);
              d.exercises = d.exercises.filter((e) => e.classId !== cls.id);
              d.announcements = d.announcements.filter((a) => a.classId !== cls.id);
              d.submissions = d.submissions.filter((s) => s.classId !== cls.id);
            });
            nav('/');
          }}><Trash2 className="size-4" /> Elimina classe</Button>
        </div>
      </Card>
    </div>
  );
}
