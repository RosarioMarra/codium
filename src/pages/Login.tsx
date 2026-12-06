import { useState, type FormEvent } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { Code2, GraduationCap, Users, Zap } from 'lucide-react';
import { supabase, errMsg } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import { Button, ErrorBox, Field, Input } from '../components/ui';

export default function Login() {
  const { session } = useAuth();
  const [params] = useSearchParams();
  const next = params.get('next') || '/';
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<'student' | 'teacher'>('student');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  if (session) return <Navigate to={next} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else {
        if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(username)) throw new Error('Username: 3-32 caratteri tra lettere, numeri, _ . -');
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { username, full_name: fullName, role }, emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        if (!data.session) setInfo('Registrazione completata! Controlla la tua email per confermare l’account.');
      }
    } catch (ex) {
      setError(errMsg(ex));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-full lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-gradient-to-br from-indigo-950 via-zinc-950 to-zinc-950 p-12 lg:flex">
        <div className="flex items-center gap-2 text-xl font-bold">
          <span className="flex size-9 items-center justify-center rounded-lg bg-indigo-600"><Code2 className="size-5" /></span> Codium
        </div>
        <div className="space-y-8">
          <h1 className="text-4xl font-bold leading-tight">L’IDE online per imparare<br />e insegnare a programmare.</h1>
          <ul className="space-y-4 text-zinc-300">
            <li className="flex gap-3"><Zap className="size-5 text-indigo-400" /> 15 linguaggi: Python, JavaScript, Java, C, C++, Go, Rust e altri</li>
            <li className="flex gap-3"><GraduationCap className="size-5 text-indigo-400" /> Classi, esercizi con correzione automatica e valutazioni</li>
            <li className="flex gap-3"><Users className="size-5 text-indigo-400" /> Editing collaborativo in tempo reale con chat</li>
          </ul>
        </div>
        <p className="text-sm text-zinc-500">© {new Date().getFullYear()} Codium</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <form onSubmit={submit} className="w-full max-w-sm space-y-4">
          <h2 className="text-2xl font-bold">{mode === 'login' ? 'Accedi' : 'Crea un account'}</h2>
          <ErrorBox error={error} />
          {info && <div className="rounded-md border border-emerald-900 bg-emerald-950/50 px-3 py-2 text-sm text-emerald-300">{info}</div>}
          {mode === 'signup' && (
            <>
              <Field label="Nome completo"><Input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Mario Rossi" /></Field>
              <Field label="Username"><Input required value={username} onChange={(e) => setUsername(e.target.value)} placeholder="mario.rossi" /></Field>
              <div className="grid grid-cols-2 gap-2">
                {(['student', 'teacher'] as const).map((r) => (
                  <button
                    type="button"
                    key={r}
                    onClick={() => setRole(r)}
                    className={`rounded-md border px-3 py-2 text-sm ${role === r ? 'border-indigo-500 bg-indigo-500/10 text-white' : 'border-zinc-700 text-zinc-400'}`}
                  >
                    {r === 'student' ? 'Studente' : 'Docente'}
                  </button>
                ))}
              </div>
            </>
          )}
          <Field label="Email"><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></Field>
          <Field label="Password"><Input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></Field>
          <Button type="submit" loading={loading} className="w-full">{mode === 'login' ? 'Accedi' : 'Registrati'}</Button>
          <p className="text-center text-sm text-zinc-400">
            {mode === 'login' ? 'Non hai un account?' : 'Hai già un account?'}{' '}
            <button type="button" className="text-indigo-400 hover:underline" onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}>
              {mode === 'login' ? 'Registrati' : 'Accedi'}
            </button>
          </p>
        </form>
      </div>
    </div>
  );
}
