import { useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Plus, School, Radio, KeyRound, Clock, XCircle, Mail, FolderCode, ArrowRight, GraduationCap, BookOpen, ShieldCheck } from 'lucide-react';
import TopBar, { RoleBadge } from '../components/TopBar';
import { Button, Field, Input, Modal, Spinner, Textarea, timeAgo } from '../components/ui';
import { authError, resendVerification, updateMyProfile, useAuth } from '../lib/auth';
import {
  acceptTeacherInvites, activeSessionsQuery, createClass, joinWithCode, myClassesQuery, useQuery, useTeacherClasses,
  type ClassRoom, type LessonSession, type MyClassRef,
} from '../lib/school';
import { useProjects } from '../lib/projects';
import { getLanguage } from '../lib/languages';
import { toast } from '../lib/toast';
import { useDialog } from '../components/dialogs';

export function Page({ children, wide }: { children: ReactNode; wide?: boolean }) {
  return (
    <div className="h-full overflow-auto bg-ide-bg">
      <TopBar />
      <main className={`mx-auto px-4 py-6 sm:px-6 sm:py-8 ${wide ? 'max-w-7xl' : 'max-w-6xl'}`}>{children}</main>
    </div>
  );
}

/** Pagina che richiede l'accesso. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, profile, loading } = useAuth();
  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/accedi" replace state={{ next: location.hash.slice(1) || '/dashboard' }} />;
  if (!profile) return <Navigate to="/benvenuto" replace state={{ next: location.hash.slice(1) || '/dashboard' }} />;
  return <>{children}</>;
}

export default function Dashboard() {
  const { profile, user, isTeacher, isMaster } = useAuth();
  const [newClass, setNewClass] = useState(false);
  useEffect(() => {
    document.title = 'Area personale · Codium';
  }, []);
  if (!profile || !user) return null;
  const first = profile.name.split(' ')[0];

  return (
    <Page>
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2"><RoleBadge role={profile.role} />{profile.school && <span className="text-sm text-ide-dim">{profile.school}</span>}</div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Ciao, {first}!</h1>
          <p className="mt-1 text-ide-muted">{isTeacher ? 'Gestisci le tue classi e avvia una lezione.' : 'Qui trovi le tue classi e le lezioni in corso.'}</p>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:ml-auto sm:w-auto [&>*]:flex-1 sm:[&>*]:flex-none">
          {isMaster && <Link to="/admin" className="[&>button]:w-full"><Button variant="secondary"><ShieldCheck className="size-4" /> Amministrazione</Button></Link>}
          {isTeacher && <Button onClick={() => setNewClass(true)}><Plus className="size-4" /> Nuova classe</Button>}
        </div>
      </div>

      <div className="mt-6 space-y-3">
        {!user.emailVerified && (
          <Banner tone="info" icon={<Mail className="size-5" />}>
            Conferma il tuo indirizzo email aprendo il link che ti abbiamo inviato: serve per ricevere gli inviti alle classi.
            <button className="ml-2 font-semibold underline" onClick={() => void resendVerification()?.then(() => toast('Email inviata di nuovo', 'ok'), (e) => toast(authError(e), 'err'))}>Invia di nuovo</button>
          </Banner>
        )}
        {profile.role === 'student' && profile.teacherRequest === 'pending' && (
          <Banner tone="warn" icon={<Clock className="size-5" />}>
            <b>Richiesta docente in verifica.</b> Un amministratore controllerà la tua richiesta: appena approvata potrai creare le tue classi. Intanto puoi usare l’editor ed entrare nelle classi come studente.
          </Banner>
        )}
        {profile.role === 'student' && profile.teacherRequest === 'rejected' && (
          <Banner tone="err" icon={<XCircle className="size-5" />}>
            La richiesta come docente non è stata approvata. Se pensi sia un errore contatta l’amministratore della tua scuola.
          </Banner>
        )}
      </div>

      {isTeacher && <TeacherClasses onNew={() => setNewClass(true)} />}
      <StudentClasses />

      <section className="mt-12 grid gap-4 md:grid-cols-2">
        <Link to="/progetti" className="group flex items-center gap-4 rounded-2xl border border-ide-border bg-ide-side p-5 transition hover:border-ide-accent/60">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-ide-accent/15 text-ide-accent"><FolderCode className="size-6" /></span>
          <div className="min-w-0 flex-1">
            <div className="font-semibold">I miei progetti</div>
            <p className="text-sm text-ide-muted">Apri l’editor, crea un progetto o continua un esercizio.</p>
          </div>
          <ArrowRight className="size-5 text-ide-dim transition group-hover:translate-x-1 group-hover:text-ide-accent" />
        </Link>
        <RecentProjects />
      </section>

      {profile.role === 'student' && !profile.teacherRequest && <TeacherRequestLink />}

      <NewClassModal open={newClass} onClose={() => setNewClass(false)} />
    </Page>
  );
}

function Banner({ tone, icon, children }: { tone: 'info' | 'warn' | 'err'; icon: ReactNode; children: ReactNode }) {
  const cls = tone === 'warn' ? 'border-ide-warn/40 bg-ide-warn/10 [&>span]:text-ide-warn' : tone === 'err' ? 'border-ide-err/40 bg-ide-err/10 [&>span]:text-ide-err' : 'border-ide-accent/40 bg-ide-accent/10 [&>span]:text-ide-accent';
  return <div className={`flex items-start gap-3 rounded-xl border p-4 text-sm leading-relaxed ${cls}`}><span className="shrink-0">{icon}</span><div>{children}</div></div>;
}

function SectionHead({ icon, title, right }: { icon: ReactNode; title: string; right?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center gap-2">
      <span className="text-ide-accent">{icon}</span>
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="ml-auto">{right}</div>
    </div>
  );
}

function TeacherClasses({ onNew }: { onNew: () => void }) {
  const { profile, user } = useAuth();
  const q = useTeacherClasses(profile!.uid);
  // classi in cui un collega ci ha aggiunto come co-docenti
  useEffect(() => {
    if (!user || !profile) return;
    void acceptTeacherInvites(user, profile).then((names) => {
      if (names.length) toast(`Sei stato aggiunto come docente a: ${names.join(', ')}`, 'ok', 7000);
    }, () => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, profile?.role]);
  const [showArchived, setShowArchived] = useState(false);
  const classes = q.data.filter((c) => showArchived || !c.archived).sort((a, b) => Number(a.archived) - Number(b.archived) || a.name.localeCompare(b.name));
  const archived = q.data.filter((c) => c.archived).length;
  return (
    <section className="mt-10">
      <SectionHead icon={<GraduationCap className="size-5" />} title="Le mie classi" right={archived > 0 && (
        <button className="text-sm text-ide-muted hover:text-ide-fg" onClick={() => setShowArchived(!showArchived)}>{showArchived ? 'Nascondi archiviate' : `Mostra archiviate (${archived})`}</button>
      )} />
      {q.loading ? <Spinner /> : q.error ? <p className="text-sm text-ide-err">{q.error}</p> : !classes.length ? (
        <button onClick={onNew} className="flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-ide-border p-10 text-ide-muted transition hover:border-ide-accent hover:text-ide-fg">
          <School className="size-8" />
          <span className="font-semibold">Crea la tua prima classe</span>
          <span className="text-sm text-ide-dim">Poi invita gli studenti con un codice o via email</span>
        </button>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {classes.map((c) => <ClassCard key={c.id} c={c} teacher coTeacher={c.teacherId !== profile!.uid} />)}
          <button onClick={onNew} className="flex min-h-36 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-ide-border text-ide-muted transition hover:border-ide-accent hover:text-ide-fg">
            <Plus className="size-6" /> Nuova classe
          </button>
        </div>
      )}
    </section>
  );
}

function ClassCard({ c, teacher, coTeacher }: { c: Pick<ClassRoom, 'id' | 'name'> & Partial<ClassRoom>; teacher?: boolean; coTeacher?: boolean }) {
  const live = useQuery<LessonSession>(activeSessionsQuery(c.id), [c.id]);
  const navigate = useNavigate();
  const { profile } = useAuth();
  const lesson = live.data[0];
  const mine = !!lesson && lesson.teacherId === profile?.uid;
  return (
    <div className={`group relative flex min-h-36 flex-col overflow-hidden rounded-2xl border bg-ide-side transition hover:-translate-y-0.5 hover:shadow-xl ${c.archived ? 'opacity-60' : ''} ${lesson ? 'border-ide-ok/60' : 'border-ide-border'}`}>
      <div className="h-1.5" style={{ background: c.color ?? 'var(--ide-accent)' }} />
      <Link to={`/classe/${c.id}`} className="flex flex-1 flex-col p-4">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <div className="truncate text-lg font-semibold">{c.name}</div>
            <div className="truncate text-sm text-ide-muted">{[c.subject, c.section, c.schoolYear].filter(Boolean).join(' · ') || (teacher ? 'Nessuna descrizione' : `con ${c.teacherName ?? ''}`)}</div>
          </div>
          {coTeacher && <span className="shrink-0 rounded bg-ide-accent/15 px-1.5 text-[10px] font-semibold text-ide-accent" title={`Classe di ${c.teacherName}`}>co-docente</span>}
          {c.archived && <span className="shrink-0 rounded bg-ide-active px-1.5 text-[10px] text-ide-muted">archiviata</span>}
        </div>
        <div className="mt-auto flex items-center gap-3 pt-4 text-xs text-ide-dim">
          {!teacher && <span className="flex items-center gap-1"><BookOpen className="size-3.5" /> Apri la classe</span>}
          {teacher && c.joinCode && <span className="flex items-center gap-1 font-mono"><KeyRound className="size-3.5" /> {c.joinCode}</span>}
          {coTeacher && <span className="truncate">con {c.teacherName}</span>}
        </div>
      </Link>
      {lesson && (
        <button
          onClick={() => navigate(`/lezione/${c.id}/${lesson.id}`)}
          className="flex items-center gap-2 border-t border-ide-ok/30 bg-ide-ok/10 px-4 py-2 text-left text-sm font-semibold text-ide-ok hover:bg-ide-ok/20"
        >
          <span className="size-2 shrink-0 animate-pulse rounded-full bg-ide-ok" /> <span className="min-w-0 truncate">Lezione in corso: {lesson.title}</span>
          <span className="ml-auto flex shrink-0 items-center gap-1">{mine ? 'Riprendi' : 'Entra'} <ArrowRight className="size-4" /></span>
        </button>
      )}
    </div>
  );
}

function StudentClasses() {
  const { profile, isTeacher } = useAuth();
  const q = useQuery<MyClassRef>(myClassesQuery(profile!.uid), [profile!.uid]);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  if (isTeacher && !q.data.length) return null;

  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await joinWithCode(code, profile!);
      toast(`Sei entrato in ${r.name}`, 'ok');
      setCode('');
      navigate(`/classe/${r.classId}`);
    } catch (ex) {
      toast(authError(ex), 'err');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mt-10">
      <SectionHead icon={<BookOpen className="size-5" />} title={isTeacher ? 'Classi a cui partecipi' : 'Le mie classi'} />
      <form onSubmit={join} className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-ide-border bg-ide-side p-4">
        <Radio className="size-5 text-ide-accent" />
        <div className="mr-2 min-w-0 flex-1 basis-48">
          <div className="font-semibold">Entra in una classe</div>
          <div className="text-xs text-ide-dim">Inserisci il codice che ti ha dato il docente</div>
        </div>
        <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))} placeholder="ABC123" className="h-10 min-w-0 flex-1 font-mono text-lg tracking-[0.2em] sm:w-40 sm:flex-none" aria-label="Codice classe" />
        <Button type="submit" loading={busy} disabled={code.length < 4} className="h-10">Entra</Button>
      </form>
      {q.loading ? <Spinner /> : !q.data.length ? (
        <p className="rounded-2xl border border-dashed border-ide-border p-8 text-center text-sm text-ide-dim">Non sei ancora iscritto a nessuna classe. Chiedi il codice al tuo docente: se ti ha invitato via email, la classe comparirà qui automaticamente.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {q.data.map((c) => <ClassCard key={c.id} c={c} />)}
        </div>
      )}
    </section>
  );
}

function RecentProjects() {
  const projects = useProjects();
  const recent = [...projects].filter((p) => !p.live).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 3);
  if (!recent.length) return (
    <div className="flex items-center rounded-2xl border border-dashed border-ide-border p-5 text-sm text-ide-dim">I progetti che crei restano salvati in questo browser.</div>
  );
  return (
    <div className="rounded-2xl border border-ide-border bg-ide-side p-2">
      {recent.map((p) => {
        const l = getLanguage(p.language);
        return (
          <Link key={p.id} to={`/p/${p.id}`} className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-ide-hover">
            <span className="flex size-7 items-center justify-center rounded-md font-mono text-[10px] font-bold text-white" style={{ background: l.color }}>{l.short}</span>
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{p.name}</span>
            <span className="text-xs text-ide-dim">{timeAgo(p.updatedAt)}</span>
          </Link>
        );
      })}
    </div>
  );
}

function TeacherRequestLink() {
  const { profile } = useAuth();
  const dialog = useDialog();
  const ask = async () => {
    const school = await dialog.prompt('In quale scuola insegni? Un amministratore verificherà la richiesta.', profile?.school ?? '', 'Richiedi accesso docente');
    if (!school?.trim()) return;
    try {
      await updateMyProfile({ school: school.trim(), teacherRequest: 'pending' });
      toast('Richiesta inviata', 'ok');
    } catch (e) {
      toast(authError(e), 'err');
    }
  };
  return (
    <p className="mt-10 text-center text-sm text-ide-dim">
      Sei un docente? <button onClick={() => void ask()} className="font-semibold text-ide-accent hover:underline">Richiedi l’accesso come docente</button>
    </p>
  );
}

export function NewClassModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [f, setF] = useState({ name: '', subject: 'Informatica', section: '', schoolYear: schoolYearNow(), description: '' });
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const id = await createClass(f, profile!.name);
      toast('Classe creata', 'ok');
      onClose();
      setF({ ...f, name: '', section: '', description: '' });
      navigate(`/classe/${id}`);
    } catch (ex) {
      toast(authError(ex), 'err');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Nuova classe">
      <form onSubmit={submit} className="space-y-3">
        <Field label="Nome della classe"><Input required autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="3ª B Informatica" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Materia"><Input value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} /></Field>
          <Field label="Sezione / gruppo"><Input value={f.section} onChange={(e) => setF({ ...f, section: e.target.value })} placeholder="3B" /></Field>
        </div>
        <Field label="Anno scolastico"><Input value={f.schoolYear} onChange={(e) => setF({ ...f, schoolYear: e.target.value })} /></Field>
        <Field label="Descrizione (facoltativa)"><Textarea rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Programma, orari, indicazioni per gli studenti…" /></Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>Annulla</Button>
          <Button type="submit" loading={busy} disabled={!f.name.trim()}>Crea classe</Button>
        </div>
      </form>
    </Modal>
  );
}

export function schoolYearNow() {
  const d = new Date();
  const y = d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1;
  return `${y}/${String(y + 1).slice(2)}`;
}
