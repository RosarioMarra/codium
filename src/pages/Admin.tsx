import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ShieldCheck, UserCheck, Users, School, Check, X, Search, Trash2, Clock, KeyRound, Crown } from 'lucide-react';
import { Page } from './Dashboard';
import { RoleBadge, ROLE_LABEL } from '../components/TopBar';
import { Avatar, Button, Field, Input, Select, Spinner } from '../components/ui';
import { authError, useAuth, type Profile, type Role } from '../lib/auth';
import {
  allClassesQuery, authorizeEmail, fmtDate, masterEmailsQuery, rejectTeacher, revokeEmail, setUserRole, teacherEmailsQuery, usersQuery, useQuery,
  type ClassRoom,
} from '../lib/school';
import { toast } from '../lib/toast';
import { useDialog } from '../components/dialogs';
import type { Timestamp } from 'firebase/firestore';

type Tab = 'richieste' | 'utenti' | 'autorizzazioni' | 'classi';
type UserRow = Profile & { id: string };
type EmailRow = { id: string; note?: string; createdAt?: Timestamp };

export default function Admin() {
  const { isMaster, profile } = useAuth();
  const users = useQuery<UserRow>(isMaster ? usersQuery() : null, [isMaster]);
  const classes = useQuery<ClassRoom>(isMaster ? allClassesQuery() : null, [isMaster]);
  const [tab, setTab] = useState<Tab>('richieste');
  useEffect(() => {
    document.title = 'Amministrazione · Codium';
  }, []);
  if (!profile) return null;
  if (!isMaster) return <Navigate to="/dashboard" replace />;

  const pending = users.data.filter((u) => u.role === 'student' && u.teacherRequest === 'pending');
  const count = (r: Role) => users.data.filter((u) => u.role === r).length;

  return (
    <Page>
      <div className="flex items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-xl bg-amber-500/15 text-amber-500"><ShieldCheck className="size-6" /></span>
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Amministrazione</h1>
          <p className="text-ide-muted">Verifica i docenti, gestisci i ruoli e autorizza le email della tua scuola.</p>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Utenti" value={users.data.length} icon={<Users className="size-4" />} />
        <Stat label="Studenti" value={count('student')} icon={<Users className="size-4" />} />
        <Stat label="Docenti" value={count('teacher')} icon={<UserCheck className="size-4" />} />
        <Stat label="Master" value={count('master')} icon={<Crown className="size-4" />} />
        <Stat label="Classi" value={classes.data.length} icon={<School className="size-4" />} />
      </div>

      <nav className="mt-8 flex gap-1 overflow-x-auto border-b border-ide-border">
        {([['richieste', `Richieste docenti${pending.length ? ` (${pending.length})` : ''}`, Clock], ['utenti', 'Utenti', Users], ['autorizzazioni', 'Email autorizzate', KeyRound], ['classi', 'Classi', School]] as const).map(([k, label, Icon]) => (
          <button key={k} onClick={() => setTab(k)} className={`flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-3 text-sm font-medium ${tab === k ? 'border-ide-accent text-ide-fg' : 'border-transparent text-ide-muted hover:text-ide-fg'}`}>
            <Icon className="size-4" /> {label}
          </button>
        ))}
      </nav>

      <div className="mt-6">
        {users.loading ? <Spinner /> : users.error ? <p className="text-ide-err">{users.error}</p> : (
          <>
            {tab === 'richieste' && <Requests rows={pending} />}
            {tab === 'utenti' && <UsersTable rows={users.data} me={profile.uid} />}
            {tab === 'autorizzazioni' && <Authorizations />}
            {tab === 'classi' && <ClassesTable rows={classes.data} />}
          </>
        )}
      </div>
    </Page>
  );
}

function Stat({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-ide-border bg-ide-side p-4">
      <div className="flex items-center gap-1.5 text-xs text-ide-muted">{icon} {label}</div>
      <div className="mt-1 text-2xl font-bold">{value}</div>
    </div>
  );
}

function UserCell({ u }: { u: UserRow }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      {u.photo ? <img src={u.photo} alt="" className="size-8 rounded-full" referrerPolicy="no-referrer" /> : <Avatar name={u.name} size={32} />}
      <div className="min-w-0">
        <div className="truncate text-sm font-medium">{u.name}</div>
        <div className="truncate text-xs text-ide-dim">{u.email}</div>
      </div>
    </div>
  );
}

function Requests({ rows }: { rows: UserRow[] }) {
  if (!rows.length) return <p className="rounded-xl border border-dashed border-ide-border p-10 text-center text-sm text-ide-dim">Nessuna richiesta in attesa. Quando qualcuno si registra come docente, la richiesta compare qui.</p>;
  return (
    <div className="space-y-2">
      {rows.map((u) => (
        <div key={u.id} className="flex flex-wrap items-center gap-4 rounded-xl border border-ide-border bg-ide-side p-4">
          <UserCell u={u} />
          <div className="text-sm">
            <div className="text-ide-muted">Scuola</div>
            <div className="font-medium">{u.school || '—'}</div>
          </div>
          <div className="text-sm">
            <div className="text-ide-muted">Iscritto</div>
            <div>{fmtDate(u.createdAt)}</div>
          </div>
          <div className="ml-auto flex gap-2">
            <Button size="sm" onClick={() => void setUserRole(u.id, 'teacher').then(() => toast(`${u.name} ora è docente`, 'ok'), (e) => toast(authError(e), 'err'))}><Check className="size-4" /> Approva</Button>
            <Button size="sm" variant="secondary" onClick={() => void rejectTeacher(u.id).then(() => toast('Richiesta rifiutata'), (e) => toast(authError(e), 'err'))}><X className="size-4" /> Rifiuta</Button>
          </div>
        </div>
      ))}
    </div>
  );
}

function UsersTable({ rows, me }: { rows: UserRow[]; me: string }) {
  const [q, setQ] = useState('');
  const [role, setRole] = useState<'' | Role>('');
  const dialog = useDialog();
  const list = useMemo(
    () => rows.filter((u) => (!role || u.role === role) && `${u.name} ${u.email} ${u.school}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name)),
    [rows, q, role],
  );
  const change = async (u: UserRow, r: Role) => {
    if (u.id === me && r !== 'master') {
      if (!(await dialog.confirm('Stai togliendo a te stesso il ruolo di master. Continuare?', { title: 'Attenzione', danger: true }))) return;
    } else if (r === 'master' && !(await dialog.confirm(`Nominare ${u.name} master? Potrà approvare docenti e gestire tutti gli utenti.`, { title: 'Nuovo master' }))) return;
    await setUserRole(u.id, r).then(() => toast(`${u.name}: ${ROLE_LABEL[r]}`, 'ok'), (e) => toast(authError(e), 'err'));
  };
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-2">
        <div className="relative w-72">
          <Search className="absolute top-2 left-2.5 size-4 text-ide-dim" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cerca per nome, email, scuola" className="pl-8" aria-label="Cerca utenti" />
        </div>
        <Select value={role} onChange={(e) => setRole(e.target.value as Role | '')} className="w-40" aria-label="Filtra per ruolo">
          <option value="">Tutti i ruoli</option>
          <option value="student">Studenti</option>
          <option value="teacher">Docenti</option>
          <option value="master">Master</option>
        </Select>
      </div>
      <div className="overflow-hidden rounded-xl border border-ide-border">
        <table className="w-full text-left text-sm">
          <thead className="bg-ide-side text-xs text-ide-muted">
            <tr><th className="px-4 py-2 font-medium">Utente</th><th className="hidden px-4 py-2 font-medium md:table-cell">Scuola</th><th className="hidden px-4 py-2 font-medium sm:table-cell">Iscritto</th><th className="px-4 py-2 font-medium">Ruolo</th></tr>
          </thead>
          <tbody className="divide-y divide-ide-border">
            {list.map((u) => (
              <tr key={u.id} className="bg-ide-bg">
                <td className="px-4 py-2.5"><UserCell u={u} /></td>
                <td className="hidden px-4 py-2.5 text-ide-muted md:table-cell">{u.school || '—'}{u.teacherRequest === 'pending' && <span className="ml-2 rounded bg-ide-warn/15 px-1.5 text-[10px] font-semibold text-ide-warn">richiede docente</span>}</td>
                <td className="hidden px-4 py-2.5 text-ide-dim sm:table-cell">{fmtDate(u.createdAt)}</td>
                <td className="px-4 py-2.5">
                  <Select value={u.role} onChange={(e) => void change(u, e.target.value as Role)} className="w-32 py-1 text-xs" aria-label={`Ruolo di ${u.name}`}>
                    <option value="student">Studente</option>
                    <option value="teacher">Docente</option>
                    <option value="master">Master</option>
                  </Select>
                </td>
              </tr>
            ))}
            {!list.length && <tr><td colSpan={4} className="px-4 py-6 text-center text-ide-dim">Nessun utente trovato.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Authorizations() {
  const teachers = useQuery<EmailRow>(teacherEmailsQuery(), []);
  const masters = useQuery<EmailRow>(masterEmailsQuery(), []);
  const [email, setEmail] = useState('');
  const [kind, setKind] = useState<'teacher' | 'master'>('teacher');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const dialog = useDialog();
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const emails = email.split(/[\s,;]+/).filter(Boolean);
      let promoted = 0;
      for (const em of emails) promoted += await authorizeEmail(kind, em, note);
      toast(`${emails.length} email autorizzate come ${kind === 'master' ? 'master' : 'docenti'}${promoted ? ` · ${promoted} account già esistenti aggiornati` : ''}`, 'ok', 5000);
      setEmail('');
      setNote('');
    } catch (ex) {
      toast(authError(ex), 'err');
    } finally {
      setBusy(false);
    }
  };
  const listOf = (k: 'teacher' | 'master', rows: EmailRow[]) => (
    <div>
      <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-ide-muted"><RoleBadge role={k} /> {rows.length}</h3>
      {!rows.length ? <p className="text-sm text-ide-dim">Nessuna email.</p> : (
        <div className="divide-y divide-ide-border overflow-hidden rounded-xl border border-ide-border bg-ide-side">
          {rows.map((r) => (
            <div key={r.id} className="flex items-center gap-2 px-3 py-2">
              <div className="min-w-0 flex-1">
                <div className="truncate font-mono text-xs">{r.id}</div>
                {r.note && <div className="truncate text-[11px] text-ide-dim">{r.note}</div>}
              </div>
              <button title="Revoca autorizzazione" className="text-ide-dim hover:text-ide-err" onClick={async () => {
                if (await dialog.confirm(`Revocare l’autorizzazione di ${r.id}? Il ruolo degli account già esistenti va cambiato dalla scheda Utenti.`, { title: 'Revoca', danger: true })) await revokeEmail(k, r.id);
              }}><Trash2 className="size-4" /></button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
      <form onSubmit={submit} className="space-y-3 rounded-2xl border border-ide-border bg-ide-side p-5">
        <h2 className="text-lg font-semibold">Autorizza in anticipo</h2>
        <p className="text-sm text-ide-muted">Chi accede con una di queste email (verificata) riceve subito il ruolo indicato, senza passare dalla richiesta. Se l’account esiste già viene promosso ora.</p>
        <Field label="Email (una o più)"><Input required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="docente@scuola.it" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Ruolo">
            <Select value={kind} onChange={(e) => setKind(e.target.value as 'teacher' | 'master')}>
              <option value="teacher">Docente</option>
              <option value="master">Master</option>
            </Select>
          </Field>
          <Field label="Nota (facoltativa)"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Liceo Volta" /></Field>
        </div>
        <Button type="submit" loading={busy}>Autorizza</Button>
      </form>
      <div className="space-y-6">
        {listOf('master', masters.data)}
        {listOf('teacher', teachers.data)}
      </div>
    </div>
  );
}

function ClassesTable({ rows }: { rows: ClassRoom[] }) {
  const list = [...rows].sort((a, b) => a.teacherName.localeCompare(b.teacherName) || a.name.localeCompare(b.name));
  if (!list.length) return <p className="text-sm text-ide-dim">Nessuna classe creata.</p>;
  return (
    <div className="overflow-hidden rounded-xl border border-ide-border">
      <table className="w-full text-left text-sm">
        <thead className="bg-ide-side text-xs text-ide-muted">
          <tr><th className="px-4 py-2 font-medium">Classe</th><th className="px-4 py-2 font-medium">Docente</th><th className="hidden px-4 py-2 font-medium sm:table-cell">Codice</th><th className="hidden px-4 py-2 font-medium md:table-cell">Creata</th></tr>
        </thead>
        <tbody className="divide-y divide-ide-border">
          {list.map((c) => (
            <tr key={c.id}>
              <td className="px-4 py-2.5"><Link to={`/classe/${c.id}`} className="font-medium hover:text-ide-accent">{c.name}</Link><div className="text-xs text-ide-dim">{[c.subject, c.section, c.schoolYear].filter(Boolean).join(' · ')}{c.archived ? ' · archiviata' : ''}</div></td>
              <td className="px-4 py-2.5 text-ide-muted">{c.teacherName}</td>
              <td className="hidden px-4 py-2.5 font-mono text-xs sm:table-cell">{c.joinCode}</td>
              <td className="hidden px-4 py-2.5 text-ide-dim md:table-cell">{fmtDate(c.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
