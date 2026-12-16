import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { GraduationCap, Laptop, Mail, ArrowLeft, Clock } from 'lucide-react';
import { authError, createProfile, loginWithEmail, loginWithGoogle, logout, registerWithEmail, resetPassword, useAuth } from '../lib/auth';
import { Button, Field, Input, Spinner } from '../components/ui';
import { Logo } from '../components/TopBar';
import { toast } from '../lib/toast';

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" className="size-5" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function AuthLayout({ children, side }: { children: React.ReactNode; side?: React.ReactNode }) {
  return (
    <div className="grid h-full overflow-auto bg-ide-bg lg:grid-cols-2">
      <div className="flex flex-col px-6 py-6 sm:px-12">
        <div className="flex items-center justify-between">
          <Logo />
          <Link to="/" className="flex items-center gap-1 text-sm text-ide-muted hover:text-ide-fg"><ArrowLeft className="size-4" /> Home</Link>
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">{children}</div>
      </div>
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-indigo-600 via-violet-700 to-slate-900 lg:block">
        <div className="absolute inset-0 opacity-20" style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, white 1px, transparent 0)', backgroundSize: '28px 28px' }} />
        <div className="relative flex h-full flex-col justify-end p-14 text-white">
          {side ?? (
            <>
              <p className="text-3xl leading-snug font-bold">“Il modo migliore per imparare a programmare è vedere qualcuno farlo, e poi provarci insieme.”</p>
              <p className="mt-4 text-white/70">Con Codium la lezione di informatica diventa un laboratorio condiviso: ogni studente segue dal proprio PC, esegue il codice e partecipa.</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function Login() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, profile, loading } = useAuth();
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>(location.search.includes('registrati') ? 'register' : 'login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const next = (location.state as { next?: string } | null)?.next;

  useEffect(() => {
    document.title = mode === 'register' ? 'Registrati · Codium' : 'Accedi · Codium';
  }, [mode]);

  if (loading) return <Spinner />;
  if (user && profile) return <Navigate to={next ?? '/dashboard'} replace />;
  if (user && !profile) return <Navigate to="/benvenuto" replace state={{ next }} />;

  const run = async (fn: () => Promise<unknown>) => {
    setErr('');
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setErr(authError(e));
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'login') void run(() => loginWithEmail(email, password));
    else if (mode === 'register') void run(() => registerWithEmail(name, email, password));
    else void run(async () => {
      await resetPassword(email);
      toast('Ti abbiamo inviato un’email per reimpostare la password', 'ok', 6000);
      setMode('login');
    });
  };

  return (
    <AuthLayout>
      <h1 className="text-2xl font-bold tracking-tight">{mode === 'register' ? 'Crea il tuo account' : mode === 'reset' ? 'Recupera la password' : 'Bentornato'}</h1>
      <p className="mt-1 text-sm text-ide-muted">
        {mode === 'register' ? 'Docenti e studenti si registrano allo stesso modo: il ruolo si sceglie subito dopo.' : mode === 'reset' ? 'Inserisci la tua email: riceverai un link per sceglierne una nuova.' : 'Accedi per ritrovare le tue classi e le lezioni.'}
      </p>

      {mode !== 'reset' && (
        <>
          <button
            onClick={() => void run(loginWithGoogle)}
            disabled={busy}
            className="mt-6 flex h-11 w-full items-center justify-center gap-3 rounded-lg border border-ide-border bg-ide-raised font-medium transition hover:bg-ide-hover disabled:opacity-50"
          >
            <GoogleIcon /> Continua con Google
          </button>
          <div className="my-5 flex items-center gap-3 text-xs text-ide-dim"><span className="h-px flex-1 bg-ide-border" /> oppure con email <span className="h-px flex-1 bg-ide-border" /></div>
        </>
      )}

      <form onSubmit={submit} className={`space-y-3 ${mode === 'reset' ? 'mt-6' : ''}`}>
        {mode === 'register' && (
          <Field label="Nome e cognome"><Input required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Mario Rossi" /></Field>
        )}
        <Field label="Email"><Input required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nome@scuola.it" /></Field>
        {mode !== 'reset' && (
          <Field label="Password" hint={mode === 'register' ? 'Almeno 6 caratteri' : undefined}>
            <Input required type="password" minLength={6} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
        )}
        {err && <p role="alert" className="rounded-md bg-ide-err/10 px-3 py-2 text-sm text-ide-err">{err}</p>}
        <Button type="submit" loading={busy} className="h-11 w-full">
          {mode === 'register' ? 'Crea account' : mode === 'reset' ? 'Invia link' : 'Accedi'}
        </Button>
      </form>

      <div className="mt-6 space-y-2 text-center text-sm text-ide-muted">
        {mode === 'login' && (
          <>
            <button className="hover:text-ide-fg" onClick={() => setMode('reset')}>Password dimenticata?</button>
            <p>Non hai un account? <button className="font-semibold text-ide-accent hover:underline" onClick={() => { setErr(''); setMode('register'); navigate('/accedi?registrati', { replace: true }); }}>Registrati</button></p>
          </>
        )}
        {mode !== 'login' && <p>Hai già un account? <button className="font-semibold text-ide-accent hover:underline" onClick={() => { setErr(''); setMode('login'); navigate('/accedi', { replace: true }); }}>Accedi</button></p>}
      </div>
    </AuthLayout>
  );
}

/** Primo accesso: nome, scuola e ruolo. */
export function Welcome() {
  const { user, profile, loading } = useAuth();
  const location = useLocation();
  const [name, setName] = useState('');
  const [school, setSchool] = useState('');
  const [role, setRole] = useState<'student' | 'teacher'>('student');
  const [busy, setBusy] = useState(false);
  const next = (location.state as { next?: string } | null)?.next;

  useEffect(() => {
    if (user) setName((n) => n || user.displayName || '');
  }, [user]);

  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/accedi" replace />;
  if (profile) return <Navigate to={next ?? '/dashboard'} replace />;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await createProfile({ name, school, wantsTeacher: role === 'teacher' });
    } catch (ex) {
      toast(authError(ex), 'err');
      setBusy(false);
    }
  };

  return (
    <AuthLayout side={
      <>
        <p className="text-3xl leading-snug font-bold">Un ultimo passo.</p>
        <p className="mt-4 text-white/70">Gli studenti possono iniziare subito. I docenti vengono verificati da un amministratore prima di poter creare classi: nel frattempo puoi già usare l’editor.</p>
      </>
    }>
      <h1 className="text-2xl font-bold tracking-tight">Benvenuto in Codium</h1>
      <p className="mt-1 text-sm text-ide-muted">Accesso effettuato come <b>{user.email}</b></p>
      <form onSubmit={save} className="mt-6 space-y-4">
        <Field label="Nome e cognome"><Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Mario Rossi" /></Field>
        <div>
          <span className="text-xs font-medium text-ide-muted">Sono…</span>
          <div className="mt-1 grid grid-cols-2 gap-2">
            <RoleCard active={role === 'student'} onClick={() => setRole('student')} icon={<Laptop className="size-5" />} title="Studente" text="Entro nelle classi dei miei docenti" />
            <RoleCard active={role === 'teacher'} onClick={() => setRole('teacher')} icon={<GraduationCap className="size-5" />} title="Docente" text="Creo classi e tengo lezioni" />
          </div>
        </div>
        <Field label={role === 'teacher' ? 'Scuola' : 'Scuola (facoltativo)'} hint={role === 'teacher' ? 'Serve all’amministratore per verificare la richiesta' : undefined}>
          <Input required={role === 'teacher'} value={school} onChange={(e) => setSchool(e.target.value)} placeholder="IIS Galileo Galilei, Roma" />
        </Field>
        {role === 'teacher' && (
          <p className="flex gap-2 rounded-lg bg-ide-warn/10 p-3 text-xs leading-relaxed text-ide-fg">
            <Clock className="size-4 shrink-0 text-ide-warn" />
            La richiesta di accesso come docente sarà verificata da un amministratore. Se la tua email è già stata autorizzata, sarai docente da subito.
          </p>
        )}
        {!user.emailVerified && (
          <p className="flex gap-2 rounded-lg bg-ide-accent/10 p-3 text-xs leading-relaxed">
            <Mail className="size-4 shrink-0 text-ide-accent" />
            Ti abbiamo inviato un’email di conferma: aprila per verificare l’indirizzo (serve per accettare gli inviti alle classi).
          </p>
        )}
        <Button type="submit" loading={busy} className="h-11 w-full" disabled={!name.trim()}>Continua</Button>
        <button type="button" onClick={() => void logout()} className="w-full text-center text-sm text-ide-dim hover:text-ide-fg">Esci e usa un altro account</button>
      </form>
    </AuthLayout>
  );
}

function RoleCard({ active, onClick, icon, title, text }: { active: boolean; onClick: () => void; icon: React.ReactNode; title: string; text: string }) {
  return (
    <button type="button" onClick={onClick} className={`rounded-xl border p-3 text-left transition ${active ? 'border-ide-accent bg-ide-accent/10 ring-1 ring-ide-accent' : 'border-ide-border hover:bg-ide-hover'}`}>
      <span className={active ? 'text-ide-accent' : 'text-ide-muted'}>{icon}</span>
      <span className="mt-1 block font-semibold">{title}</span>
      <span className="block text-[11px] leading-snug text-ide-dim">{text}</span>
    </button>
  );
}
