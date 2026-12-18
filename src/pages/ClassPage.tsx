import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  ArrowLeft, Users, Radio, BookOpen, Settings, Copy, RefreshCw, Maximize2, Mail, Trash2, UserMinus, Play, Square, ArrowRight,
  FileCode, Archive, ArchiveRestore, Eye, Pencil, Search, LogOut, Download, Clock, KeyRound, GraduationCap, UserPlus, Crown,
} from 'lucide-react';
import { Page } from './Dashboard';
import { Avatar, Button, Field, Input, Modal, Select, Spinner, Textarea } from '../components/ui';
import { authError, useAuth } from '../lib/auth';
import {
  addMaterial, cancelInvite, cancelTeacherInvite, deleteClass, deleteMaterial, endLesson, fmtDate, inviteCoTeacher, inviteEmails, invitesQuery,
  leaveClass, materialsQuery, membersQuery, regenerateCode, removeCoTeacher, removeMember, sessionsQuery, teachesClass, teacherInvitesQuery,
  updateClass, useDoc, useQuery,
  type ClassRoom, type Invite, type LessonSession, type Material, type Member, type TeacherInvite,
} from '../lib/school';
import { createProject, loadProject, useProjects } from '../lib/projects';
import { LANGUAGES, getLanguage } from '../lib/languages';
import { toast } from '../lib/toast';
import { useDialog } from '../components/dialogs';
import { download, zipFiles } from '../lib/share';

type Tab = 'studenti' | 'docenti' | 'lezioni' | 'materiali' | 'impostazioni';

export const appUrl = (hash: string) => `${location.origin}${location.pathname}#${hash}`;

function useQr(text: string | null, size = 240) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!text) return setUrl(null);
    void QRCode.toDataURL(text, { width: size, margin: 1 }).then(setUrl);
  }, [text, size]);
  return url;
}

export default function ClassPage() {
  const { id = '' } = useParams();
  const { profile, isMaster } = useAuth();
  const c = useDoc<ClassRoom>(`classes/${id}`);
  const [tab, setTab] = useState<Tab>('lezioni');

  useEffect(() => {
    if (c.data) document.title = `${c.data.name} · Codium`;
  }, [c.data]);

  if (c.loading) return <Page><Spinner /></Page>;
  if (!c.data) {
    return (
      <Page>
        <div className="py-20 text-center">
          <p className="text-lg font-semibold">Classe non disponibile</p>
          <p className="mt-1 text-ide-muted">{c.error === 'denied' ? 'Non fai parte di questa classe.' : 'La classe non esiste o è stata eliminata.'}</p>
          <Link to="/dashboard" className="mt-4 inline-block text-ide-accent hover:underline">Torna all’area personale</Link>
        </div>
      </Page>
    );
  }
  const cls = c.data;
  // docente della classe (proprietario o co-docente): gestisce lezioni, studenti e materiali
  const owner = teachesClass(cls, profile?.uid) || isMaster;
  const coNames = Object.values(cls.coTeachers ?? {}).map((t) => t.name);

  return (
    <Page>
      <Link to="/dashboard" className="inline-flex items-center gap-1 text-sm text-ide-muted hover:text-ide-fg"><ArrowLeft className="size-4" /> Area personale</Link>
      <div className="mt-4 overflow-hidden rounded-3xl border border-ide-border bg-ide-side">
        <div className="h-2" style={{ background: cls.color }} />
        <div className="flex flex-wrap items-end gap-4 p-4 sm:p-6">
          <div className="min-w-0 flex-1 basis-64">
            <div className="text-sm text-ide-muted">{[cls.subject, cls.section, cls.schoolYear].filter(Boolean).join(' · ')}</div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight break-words sm:text-3xl">{cls.name}</h1>
            <div className="mt-1 text-sm text-ide-dim">
              {coNames.length ? 'Docenti' : 'Docente'}: {[cls.teacherName, ...coNames].join(', ')}{cls.archived && ' · archiviata'}
            </div>
            {cls.description && <p className="mt-3 max-w-2xl text-sm whitespace-pre-wrap text-ide-muted">{cls.description}</p>}
          </div>
          {owner && <JoinCodeCard c={cls} />}
        </div>
        {owner && (
          <nav className="flex gap-1 overflow-x-auto border-t border-ide-border px-2 [scrollbar-width:none] sm:px-4">
            {([['lezioni', 'Lezioni', Radio], ['studenti', 'Studenti', Users], ['docenti', 'Docenti', GraduationCap], ['materiali', 'Materiali', BookOpen], ['impostazioni', 'Impostazioni', Settings]] as const).map(([k, label, Icon]) => (
              <button key={k} onClick={() => setTab(k)} className={`flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-3 text-sm font-medium whitespace-nowrap transition ${tab === k ? 'border-ide-accent text-ide-fg' : 'border-transparent text-ide-muted hover:text-ide-fg'}`}>
                <Icon className="size-4" /> {label}
              </button>
            ))}
          </nav>
        )}
      </div>

      <div className="mt-6">
        {owner ? (
          <>
            {tab === 'lezioni' && <TeacherLessons c={cls} />}
            {tab === 'studenti' && <Students c={cls} />}
            {tab === 'docenti' && <Teachers c={cls} />}
            {tab === 'materiali' && <Materials c={cls} owner />}
            {tab === 'impostazioni' && <ClassSettings c={cls} />}
          </>
        ) : (
          <StudentView c={cls} />
        )}
      </div>
    </Page>
  );
}

function JoinCodeCard({ c }: { c: ClassRoom }) {
  const [big, setBig] = useState(false);
  const link = appUrl(`/entra/${c.joinCode}`);
  const qr = useQr(big ? link : null, 420);
  const copy = (t: string, w: string) => void navigator.clipboard.writeText(t).then(() => toast(`${w} copiato`, 'ok'), () => toast(t));
  return (
    <div className="w-full rounded-2xl border border-ide-border bg-ide-bg p-4 text-center sm:ml-auto sm:w-auto">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-ide-muted">Codice classe</div>
      <button onClick={() => copy(c.joinCode, 'Codice')} title="Copia codice" className="font-mono text-3xl font-bold tracking-[0.2em] text-ide-accent">{c.joinCode || '…'}</button>
      <div className="mt-2 flex justify-center gap-1">
        <Button size="sm" variant="secondary" onClick={() => copy(link, 'Link di iscrizione')}><Copy className="size-3.5" /> Link</Button>
        <Button size="sm" variant="secondary" onClick={() => setBig(true)}><Maximize2 className="size-3.5" /> Proietta</Button>
      </div>
      <Modal open={big} onClose={() => setBig(false)} title={`Entra in ${c.name}`} wide>
        <div className="flex flex-col items-center gap-8 py-4 sm:flex-row sm:justify-center">
          {qr && <img src={qr} alt="QR code per iscriversi alla classe" className="w-full max-w-72 rounded-xl bg-white p-2" />}
          <div className="space-y-4 text-center sm:text-left">
            <div>
              <div className="text-sm text-ide-muted">1. Accedi a Codium</div>
              <div className="font-mono text-xl font-semibold break-all">{location.host}{location.pathname.replace(/\/$/, '')}</div>
            </div>
            <div>
              <div className="text-sm text-ide-muted">2. Inserisci il codice della classe</div>
              <div className="font-mono text-5xl font-bold tracking-[0.15em] text-ide-accent sm:text-7xl">{c.joinCode}</div>
            </div>
            <div className="text-sm text-ide-muted">oppure inquadra il QR code</div>
          </div>
        </div>
      </Modal>
    </div>
  );
}

// ---------- lezioni ----------
function TeacherLessons({ c }: { c: ClassRoom }) {
  const navigate = useNavigate();
  const sessions = useQuery<LessonSession>(sessionsQuery(c.id), [c.id]);
  const projects = useProjects();
  const own = projects.filter((p) => !p.live);
  const [title, setTitle] = useState('');
  const [language, setLanguage] = useState('python');
  const [source, setSource] = useState<'new' | string>('new');
  const [mode, setMode] = useState<'view' | 'edit'>('view');
  const [busy, setBusy] = useState(false);
  const list = [...sessions.data].sort((a, b) => (b.startedAt?.toMillis?.() ?? Date.now()) - (a.startedAt?.toMillis?.() ?? Date.now()));
  const active = list.filter((s) => s.active);
  const past = list.filter((s) => !s.active);

  const start = async () => {
    setBusy(true);
    try {
      let pid = source;
      if (source === 'new') {
        const l = getLanguage(language);
        pid = await createProject({ name: title.trim() || `Lezione ${l.label} – ${new Date().toLocaleDateString('it-IT')}`, language });
      }
      navigate(`/p/${pid}`, { state: { startLesson: { classId: c.id, mode } } });
    } finally {
      setBusy(false);
    }
  };

  const { profile } = useAuth();
  const resume = (s: LessonSession) => {
    // lezione avviata da un collega: si entra come partecipante
    if (s.teacherId !== profile?.uid) return navigate(`/lezione/${c.id}/${s.id}`);
    const p = projects.find((x) => x.lesson?.sessionId === s.id);
    if (p) navigate(`/p/${p.id}`, { state: { live: true } });
    else toast('Il progetto di questa lezione non è in questo browser: terminala e avviane una nuova', 'err', 6000);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
      <div className="rounded-2xl border border-ide-border bg-ide-side p-5">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><Play className="size-5 text-ide-accent" /> Avvia una lezione</h2>
        <p className="mt-1 text-sm text-ide-muted">Si apre l’editor: tutto ciò che scrivi compare in tempo reale sugli schermi degli studenti della classe.</p>
        <div className="mt-4 space-y-3">
          <Field label="Cosa condividi">
            <Select value={source} onChange={(e) => setSource(e.target.value)}>
              <option value="new">Un nuovo file</option>
              {own.slice(0, 50).map((p) => <option key={p.id} value={p.id}>Progetto: {p.name}</option>)}
            </Select>
          </Field>
          {source === 'new' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Linguaggio">
                <Select value={language} onChange={(e) => setLanguage(e.target.value)}>
                  {LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
                </Select>
              </Field>
              <Field label="Titolo"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Cicli for" /></Field>
            </div>
          )}
          <div>
            <span className="text-xs font-medium text-ide-muted">Gli studenti possono…</span>
            <div className="mt-1 grid grid-cols-2 gap-2">
              <ModeCard active={mode === 'view'} onClick={() => setMode('view')} icon={<Eye className="size-4" />} title="Solo guardare" text="Seguono ed eseguono il codice" />
              <ModeCard active={mode === 'edit'} onClick={() => setMode('edit')} icon={<Pencil className="size-4" />} title="Interagire" text="Scrivono insieme a te" />
            </div>
            <p className="mt-1.5 text-[11px] text-ide-dim">Puoi cambiare modalità in qualsiasi momento durante la lezione.</p>
          </div>
          <Button className="h-11 w-full" loading={busy} onClick={() => void start()}><Radio className="size-4" /> Avvia lezione</Button>
        </div>
      </div>

      <div className="space-y-6">
        {active.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-semibold uppercase tracking-wider text-ide-muted">In corso</h3>
            <div className="space-y-2">
              {active.map((s) => (
                <div key={s.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-ide-ok/50 bg-ide-ok/10 p-3">
                  <span className="size-2.5 animate-pulse rounded-full bg-ide-ok" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{s.title}</div>
                    <div className="text-xs text-ide-muted">{s.teacherName && `${s.teacherName} · `}{getLanguage(s.language).label} · dalle {fmtDate(s.startedAt, true)} · {s.mode === 'edit' ? 'interazione' : 'solo visione'}</div>
                  </div>
                  <Button size="sm" onClick={() => resume(s)}>{s.teacherId === profile?.uid ? 'Riprendi' : 'Entra'}</Button>
                  <Button size="sm" variant="ghost" title="Termina" onClick={() => void endLesson(c.id, s.id).then(() => toast('Lezione terminata', 'ok'))}><Square className="size-3.5 fill-current" /></Button>
                </div>
              ))}
            </div>
          </div>
        )}
        <div>
          <h3 className="mb-2 text-sm font-semibold uppercase tracking-wider text-ide-muted">Lezioni svolte</h3>
          {sessions.loading ? <Spinner /> : !past.length ? <Empty text="Nessuna lezione ancora. Avviane una: gli studenti la troveranno nella loro area personale." /> : (
            <div className="divide-y divide-ide-border overflow-hidden rounded-xl border border-ide-border bg-ide-side">
              {past.slice(0, 30).map((s) => {
                const l = getLanguage(s.language);
                return (
                  <div key={s.id} className="flex items-center gap-3 px-4 py-2.5">
                    <span className="flex size-7 items-center justify-center rounded-md font-mono text-[10px] font-bold text-white" style={{ background: l.color }}>{l.short}</span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{s.title}</div>
                      <div className="text-xs text-ide-dim">{fmtDate(s.startedAt, true)}{s.teacherName && ` · ${s.teacherName}`}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ModeCard({ active, onClick, icon, title, text }: { active: boolean; onClick: () => void; icon: React.ReactNode; title: string; text: string }) {
  return (
    <button type="button" onClick={onClick} className={`rounded-xl border p-3 text-left transition ${active ? 'border-ide-accent bg-ide-accent/10 ring-1 ring-ide-accent' : 'border-ide-border hover:bg-ide-hover'}`}>
      <span className={`flex items-center gap-1.5 font-semibold ${active ? 'text-ide-accent' : ''}`}>{icon} {title}</span>
      <span className="block text-[11px] text-ide-dim">{text}</span>
    </button>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="rounded-xl border border-dashed border-ide-border p-6 text-center text-sm text-ide-dim">{text}</p>;
}

// ---------- studenti ----------
function Students({ c }: { c: ClassRoom }) {
  const members = useQuery<Member>(membersQuery(c.id), [c.id]);
  const invites = useQuery<Invite>(invitesQuery(c.id), [c.id]);
  const dialog = useDialog();
  const [emails, setEmails] = useState('');
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');
  const list = useMemo(
    () => members.data.filter((m) => `${m.name} ${m.email}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name)),
    [members.data, q],
  );

  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await inviteEmails(c, emails);
      if (!r.total) toast('Nessuna email valida trovata', 'err');
      else {
        toast(`${r.ok} ${r.ok === 1 ? 'invito creato' : 'inviti creati'}`, 'ok');
        setEmails('');
      }
    } catch (ex) {
      toast(authError(ex), 'err');
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = () => {
    const rows = [['Nome', 'Email', 'Iscritto il'], ...list.map((m) => [m.name, m.email, fmtDate(m.joinedAt)])];
    download(`${c.name} - studenti.csv`, '﻿' + rows.map((r) => r.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(';')).join('\n'), 'text/csv');
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <div>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-lg font-semibold">Studenti <span className="text-ide-dim">· {members.data.length}</span></h2>
          <div className="relative order-last w-full sm:order-none sm:w-56">
            <Search className="absolute top-2 left-2.5 size-4 text-ide-dim" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cerca" className="pl-8" aria-label="Cerca studenti" />
          </div>
          {members.data.length > 0 && <Button size="sm" variant="secondary" onClick={exportCsv} title="Esporta elenco"><Download className="size-3.5" /> CSV</Button>}
        </div>
        {members.loading ? <Spinner /> : !members.data.length ? (
          <Empty text="Nessuno studente iscritto. Condividi il codice della classe o invita gli studenti via email." />
        ) : (
          <div className="divide-y divide-ide-border overflow-hidden rounded-xl border border-ide-border bg-ide-side">
            {list.map((m) => (
              <div key={m.uid} className="group flex items-center gap-3 px-4 py-2.5">
                {m.photo ? <img src={m.photo} alt="" className="size-8 rounded-full" referrerPolicy="no-referrer" /> : <Avatar name={m.name} size={32} />}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{m.name}</div>
                  <div className="truncate text-xs text-ide-dim">{m.email}</div>
                </div>
                <span className="hidden text-xs text-ide-dim sm:inline">{m.via === 'invite' ? 'invito' : 'codice'} · {fmtDate(m.joinedAt)}</span>
                <button
                  title="Rimuovi dalla classe"
                  className="flex size-9 shrink-0 items-center justify-center rounded-md text-ide-dim hover:bg-ide-err/15 hover:text-ide-err focus:opacity-100 sm:size-8 sm:opacity-0 sm:group-hover:opacity-100"
                  onClick={async () => {
                    if (await dialog.confirm(`Rimuovere ${m.name} dalla classe?`, { title: 'Rimuovi studente', danger: true })) {
                      await removeMember(c.id, m.uid).then(() => toast('Studente rimosso', 'ok'), (e) => toast(authError(e), 'err'));
                    }
                  }}
                >
                  <UserMinus className="size-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-6">
        <form onSubmit={invite} className="rounded-2xl border border-ide-border bg-ide-side p-5">
          <h3 className="flex items-center gap-2 font-semibold"><Mail className="size-4 text-ide-accent" /> Invita via email</h3>
          <p className="mt-1 text-xs leading-relaxed text-ide-muted">Incolla una o più email (anche un elenco dal registro). Gli studenti entrano automaticamente nella classe al primo accesso con quell’indirizzo.</p>
          <Textarea rows={4} className="mt-3 font-mono text-xs" value={emails} onChange={(e) => setEmails(e.target.value)} placeholder={'mario.rossi@scuola.it\ngiulia.bianchi@scuola.it'} aria-label="Email degli studenti" />
          <Button type="submit" className="mt-2 w-full" loading={busy} disabled={!emails.trim()}>Invita</Button>
        </form>
        <div className="rounded-2xl border border-ide-border bg-ide-side p-5">
          <h3 className="flex items-center gap-2 font-semibold"><KeyRound className="size-4 text-ide-accent" /> Iscrizione con codice</h3>
          <p className="mt-1 text-xs leading-relaxed text-ide-muted">Gli studenti accedono a Codium e inseriscono il codice <b className="font-mono text-ide-fg">{c.joinCode}</b> nella loro area personale, oppure aprono il link o inquadrano il QR (pulsante “Proietta”).</p>
        </div>
        {invites.data.length > 0 && (
          <div>
            <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wider text-ide-muted"><Clock className="size-4" /> Inviti in attesa · {invites.data.length}</h3>
            <div className="divide-y divide-ide-border overflow-hidden rounded-xl border border-ide-border bg-ide-side">
              {invites.data.map((i) => (
                <div key={i.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                  <span className="min-w-0 flex-1 truncate font-mono text-xs">{i.email}</span>
                  <button title="Annulla invito" className="flex size-8 items-center justify-center text-ide-dim hover:text-ide-err" onClick={() => void cancelInvite(i.id)}><Trash2 className="size-4" /></button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------- docenti ----------
function Teachers({ c }: { c: ClassRoom }) {
  const { profile, isMaster } = useAuth();
  const dialog = useDialog();
  const isOwner = c.teacherId === profile?.uid || isMaster;
  const invites = useQuery<TeacherInvite>(isOwner ? teacherInvitesQuery(c.id) : null, [c.id, isOwner]);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const co = Object.entries(c.coTeachers ?? {}).map(([uid, t]) => ({ uid, ...t })).sort((a, b) => a.name.localeCompare(b.name));

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await inviteCoTeacher(c, email, profile!.name);
      toast('Docente aggiunto: vedrà la classe al suo prossimo accesso all’area personale', 'ok', 6000);
      setEmail('');
    } catch (ex) {
      toast(authError(ex), 'err');
    } finally {
      setBusy(false);
    }
  };

  const row = (key: string, name: string, sub: string, badge: React.ReactNode, action?: React.ReactNode) => (
    <div key={key} className="flex items-center gap-3 px-4 py-3">
      <Avatar name={name} size={34} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 truncate text-sm font-medium">{name} {badge}</div>
        <div className="truncate text-xs text-ide-dim">{sub}</div>
      </div>
      {action}
    </div>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <div>
        <h2 className="mb-3 text-lg font-semibold">Docenti della classe <span className="text-ide-dim">· {co.length + 1}</span></h2>
        <div className="divide-y divide-ide-border overflow-hidden rounded-xl border border-ide-border bg-ide-side">
          {row('owner', c.teacherName, 'Ha creato la classe', <span className="inline-flex items-center gap-1 rounded bg-ide-accent/15 px-1.5 text-[10px] font-semibold text-ide-accent uppercase"><Crown className="size-3" /> titolare</span>)}
          {co.map((t) => row(t.uid, t.name, t.email, <span className="rounded bg-ide-active px-1.5 text-[10px] font-semibold text-ide-muted uppercase">co-docente</span>, isOwner && (
            <button
              title="Togli dalla classe"
              className="flex size-9 shrink-0 items-center justify-center rounded-md text-ide-dim hover:bg-ide-err/15 hover:text-ide-err"
              onClick={async () => {
                if (await dialog.confirm(`Togliere ${t.name} dai docenti della classe? Non vedrà più la classe, i suoi studenti e i materiali.`, { title: 'Togli docente', danger: true })) {
                  await removeCoTeacher(c.id, t.uid).then(() => toast('Docente tolto dalla classe', 'ok'), (e) => toast(authError(e), 'err'));
                }
              }}
            >
              <UserMinus className="size-4" />
            </button>
          )))}
        </div>
        <p className="mt-3 text-xs leading-relaxed text-ide-dim">
          I co-docenti possono avviare lezioni live, gestire studenti e inviti, pubblicare materiali e modificare i dati della classe.
          Solo il docente titolare può aggiungere o togliere docenti ed eliminare la classe.
        </p>
      </div>

      {isOwner && (
        <div className="space-y-6">
          <form onSubmit={add} className="rounded-2xl border border-ide-border bg-ide-side p-5">
            <h3 className="flex items-center gap-2 font-semibold"><UserPlus className="size-4 text-ide-accent" /> Aggiungi un docente</h3>
            <p className="mt-1 text-xs leading-relaxed text-ide-muted">
              Inserisci l’email con cui il collega accede a Codium. Deve avere un account docente: se non lo ha ancora, la classe gli comparirà appena verrà approvato.
            </p>
            <Input type="email" required className="mt-3" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="collega@scuola.it" aria-label="Email del docente" />
            <Button type="submit" className="mt-2 w-full" loading={busy} disabled={!email.trim()}><UserPlus className="size-4" /> Aggiungi alla classe</Button>
          </form>
          {invites.data.length > 0 && (
            <div>
              <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wider text-ide-muted"><Clock className="size-4" /> In attesa di accesso · {invites.data.length}</h3>
              <div className="divide-y divide-ide-border overflow-hidden rounded-xl border border-ide-border bg-ide-side">
                {invites.data.map((i) => (
                  <div key={i.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                    <span className="min-w-0 flex-1 truncate font-mono text-xs">{i.email}</span>
                    <button title="Annulla" className="flex size-8 items-center justify-center text-ide-dim hover:text-ide-err" onClick={() => void cancelTeacherInvite(i.id)}><Trash2 className="size-4" /></button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ---------- materiali ----------
function Materials({ c, owner }: { c: ClassRoom; owner?: boolean }) {
  const mats = useQuery<Material>(materialsQuery(c.id), [c.id]);
  const projects = useProjects();
  const navigate = useNavigate();
  const dialog = useDialog();
  const [add, setAdd] = useState(false);
  const list = [...mats.data].sort((a, b) => (b.createdAt?.toMillis?.() ?? Date.now()) - (a.createdAt?.toMillis?.() ?? Date.now()));

  const open = async (m: Material) => {
    const pid = await createProject({ name: m.title, language: m.language, files: m.files, entry: m.entry });
    toast('Aperta una tua copia: puoi modificarla liberamente', 'ok');
    navigate(`/p/${pid}`);
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">Materiali ed esercizi</h2>
        {owner && <Button size="sm" className="ml-auto" onClick={() => setAdd(true)}><FileCode className="size-3.5" /> Pubblica un progetto</Button>}
      </div>
      {mats.loading ? <Spinner /> : !list.length ? (
        <Empty text={owner ? 'Pubblica qui esempi, esercizi e il codice delle lezioni: gli studenti potranno aprirne una copia quando vogliono.' : 'Il docente non ha ancora pubblicato materiali.'} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {list.map((m) => {
            const l = getLanguage(m.language);
            return (
              <div key={m.id} className="flex flex-col rounded-xl border border-ide-border bg-ide-side p-4">
                <div className="flex items-start gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg font-mono text-[11px] font-bold text-white" style={{ background: l.color }}>{l.short}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-semibold">{m.title}</span>
                      <span className={`rounded px-1.5 text-[10px] font-semibold uppercase ${m.kind === 'esercizio' ? 'bg-ide-warn/15 text-ide-warn' : 'bg-ide-active text-ide-muted'}`}>{m.kind}</span>
                    </div>
                    <div className="text-xs text-ide-dim">{l.label} · {m.files.length} file · {fmtDate(m.createdAt)}</div>
                  </div>
                </div>
                {m.description && <p className="mt-2 text-sm whitespace-pre-wrap text-ide-muted">{m.description}</p>}
                <div className="mt-3 flex gap-2">
                  <Button size="sm" onClick={() => void open(m)}>Apri una copia <ArrowRight className="size-3.5" /></Button>
                  <Button size="sm" variant="ghost" onClick={() => download(`${m.title}.zip`, zipFiles(m.files, m.title) as BlobPart, 'application/zip')}><Download className="size-3.5" /></Button>
                  {owner && (
                    <Button size="sm" variant="ghost" className="ml-auto" title="Elimina" onClick={async () => {
                      if (await dialog.confirm(`Eliminare “${m.title}”?`, { title: 'Elimina materiale', danger: true })) await deleteMaterial(c.id, m.id);
                    }}><Trash2 className="size-3.5" /></Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {owner && <PublishModal open={add} onClose={() => setAdd(false)} c={c} projects={projects.filter((p) => !p.live)} />}
    </div>
  );
}

function PublishModal({ open, onClose, c, projects }: { open: boolean; onClose: () => void; c: ClassRoom; projects: { id: string; name: string; language: string }[] }) {
  const [pid, setPid] = useState('');
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<Material['kind']>('esercizio');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const sel = projects.find((p) => p.id === pid) ?? projects[0];
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sel) return;
    setBusy(true);
    try {
      const d = await loadProject(sel.id);
      if (!d) throw new Error('Progetto non trovato');
      await addMaterial(c.id, { title: title.trim() || sel.name, description, kind, language: sel.language, entry: d.entry, files: d.files });
      toast('Pubblicato nella classe', 'ok');
      onClose();
      setTitle('');
      setDescription('');
    } catch (ex) {
      toast(authError(ex), 'err');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Pubblica nella classe">
      {!projects.length ? <p className="text-sm text-ide-muted">Crea prima un progetto nell’editor.</p> : (
        <form onSubmit={submit} className="space-y-3">
          <Field label="Progetto">
            <Select value={sel?.id} onChange={(e) => setPid(e.target.value)}>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name} ({getLanguage(p.language).label})</option>)}
            </Select>
          </Field>
          <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
            <Field label="Titolo"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={sel?.name} /></Field>
            <Field label="Tipo">
              <Select value={kind} onChange={(e) => setKind(e.target.value as Material['kind'])}>
                <option value="esercizio">Esercizio</option>
                <option value="esempio">Esempio</option>
                <option value="lezione">Lezione</option>
              </Select>
            </Field>
          </div>
          <Field label="Consegna / descrizione"><Textarea rows={4} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Scrivi un programma che chiede un numero e stampa la sua tabellina…" /></Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>Annulla</Button>
            <Button type="submit" loading={busy}>Pubblica</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

// ---------- impostazioni ----------
function ClassSettings({ c }: { c: ClassRoom }) {
  const navigate = useNavigate();
  const dialog = useDialog();
  const { profile, isMaster } = useAuth();
  const isOwner = c.teacherId === profile?.uid || isMaster;
  const [f, setF] = useState({ name: c.name, subject: c.subject, section: c.section, schoolYear: c.schoolYear, description: c.description });
  const [busy, setBusy] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    await updateClass(c.id, f).then(() => toast('Modifiche salvate', 'ok'), (ex) => toast(authError(ex), 'err'));
    setBusy(false);
  };
  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <form onSubmit={save} className="space-y-3 rounded-2xl border border-ide-border bg-ide-side p-5">
        <h2 className="text-lg font-semibold">Dati della classe</h2>
        <Field label="Nome"><Input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Materia"><Input value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} /></Field>
          <Field label="Sezione"><Input value={f.section} onChange={(e) => setF({ ...f, section: e.target.value })} /></Field>
          <Field label="Anno"><Input value={f.schoolYear} onChange={(e) => setF({ ...f, schoolYear: e.target.value })} /></Field>
        </div>
        <Field label="Descrizione"><Textarea rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        <Button type="submit" loading={busy}>Salva</Button>
      </form>
      <div className="space-y-3">
        <ActionRow icon={<RefreshCw className="size-4" />} title="Nuovo codice classe" text="Il codice attuale smette di funzionare (utile se è stato diffuso fuori dalla classe)." action="Rigenera" onClick={async () => {
          if (await dialog.confirm('Generare un nuovo codice? Quello attuale non funzionerà più.', { title: 'Nuovo codice' })) await regenerateCode(c).then((k) => toast(`Nuovo codice: ${k}`, 'ok'), (e) => toast(authError(e), 'err'));
        }} />
        <ActionRow icon={c.archived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />} title={c.archived ? 'Ripristina classe' : 'Archivia classe'} text="Le classi archiviate restano consultabili ma non compaiono tra quelle attive." action={c.archived ? 'Ripristina' : 'Archivia'} onClick={() => void updateClass(c.id, { archived: !c.archived })} />
        {isOwner ? (
          <ActionRow danger icon={<Trash2 className="size-4" />} title="Elimina classe" text="Elimina definitivamente classe, iscrizioni, lezioni e materiali." action="Elimina" onClick={async () => {
            if (await dialog.confirm(`Eliminare definitivamente “${c.name}”? L’operazione non si può annullare.`, { title: 'Elimina classe', danger: true })) {
              await deleteClass(c).then(() => { toast('Classe eliminata', 'ok'); navigate('/dashboard'); }, (e) => toast(authError(e), 'err'));
            }
          }} />
        ) : (
          <ActionRow danger icon={<LogOut className="size-4" />} title="Lascia la classe" text={`Non sarai più docente di questa classe. Solo ${c.teacherName} può aggiungerti di nuovo.`} action="Lascia" onClick={async () => {
            if (await dialog.confirm(`Lasciare “${c.name}”? Non vedrai più la classe tra le tue.`, { title: 'Lascia la classe', danger: true })) {
              await removeCoTeacher(c.id, profile!.uid).then(() => { toast('Hai lasciato la classe', 'ok'); navigate('/dashboard'); }, (e) => toast(authError(e), 'err'));
            }
          }} />
        )}
      </div>
    </div>
  );
}

function ActionRow({ icon, title, text, action, onClick, danger }: { icon: React.ReactNode; title: string; text: string; action: string; onClick: () => void; danger?: boolean }) {
  return (
    <div className={`flex flex-wrap items-center gap-3 rounded-xl border p-4 sm:flex-nowrap ${danger ? 'border-ide-err/40' : 'border-ide-border'} bg-ide-side`}>
      <span className={danger ? 'text-ide-err' : 'text-ide-muted'}>{icon}</span>
      <div className="min-w-0 flex-1 basis-40">
        <div className="text-sm font-semibold">{title}</div>
        <div className="text-xs text-ide-dim">{text}</div>
      </div>
      <Button size="sm" variant={danger ? 'danger' : 'secondary'} onClick={onClick}>{action}</Button>
    </div>
  );
}

// ---------- vista studente ----------
function StudentView({ c }: { c: ClassRoom }) {
  const sessions = useQuery<LessonSession>(sessionsQuery(c.id), [c.id]);
  const navigate = useNavigate();
  const dialog = useDialog();
  const active = sessions.data.filter((s) => s.active);
  return (
    <div className="space-y-8">
      {active.length ? active.map((s) => (
        <button key={s.id} onClick={() => navigate(`/lezione/${c.id}/${s.id}`)} className="flex w-full flex-wrap items-center gap-4 rounded-2xl border border-ide-ok/50 bg-ide-ok/10 p-4 text-left transition hover:bg-ide-ok/15 sm:flex-nowrap sm:p-5">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-ide-ok/20"><Radio className="size-6 text-ide-ok" /></span>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold uppercase tracking-wider text-ide-ok">Lezione in corso</div>
            <div className="truncate text-xl font-bold">{s.title}</div>
            <div className="text-sm text-ide-muted">{s.teacherName} · {getLanguage(s.language).label} · {s.mode === 'edit' ? 'puoi scrivere anche tu' : 'segui il docente'}</div>
          </div>
          <span className="flex w-full items-center justify-center gap-1 rounded-lg bg-ide-ok px-4 py-2 font-semibold text-white sm:w-auto">Entra <ArrowRight className="size-4" /></span>
        </button>
      )) : (
        <div className="flex items-center gap-3 rounded-2xl border border-ide-border bg-ide-side p-5 text-sm text-ide-muted">
          <Radio className="size-5 text-ide-dim" /> Nessuna lezione in corso. Quando il docente ne avvia una, la trovi qui e nella tua area personale.
        </div>
      )}
      <Materials c={c} />
      <div className="border-t border-ide-border pt-6 text-right">
        <Button variant="ghost" size="sm" onClick={async () => {
          if (await dialog.confirm(`Uscire da “${c.name}”? Potrai rientrare con il codice della classe.`, { title: 'Esci dalla classe', danger: true })) {
            await leaveClass(c.id);
            navigate('/dashboard');
          }
        }}><LogOut className="size-3.5" /> Esci dalla classe</Button>
      </div>
    </div>
  );
}
