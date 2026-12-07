import { useState, type FormEvent } from 'react';
import { Code2, GraduationCap, Users, Zap, HardDrive } from 'lucide-react';
import { now, uid, update } from '../lib/store';
import { Button, Field, Input } from '../components/ui';

export default function Onboarding() {
  const [name, setName] = useState('');
  const [role, setRole] = useState<'student' | 'teacher'>('student');
  const start = (e: FormEvent) => {
    e.preventDefault();
    update((d) => {
      d.profile = { id: uid(), name: name.trim(), role, createdAt: now() };
    });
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
            <li className="flex gap-3"><Zap className="size-5 shrink-0 text-indigo-400" /> Python, JavaScript, TypeScript e SQL eseguiti nel browser, più altri 11 linguaggi con un server di esecuzione</li>
            <li className="flex gap-3"><GraduationCap className="size-5 shrink-0 text-indigo-400" /> Classi, esercizi con correzione automatica e valutazioni</li>
            <li className="flex gap-3"><Users className="size-5 shrink-0 text-indigo-400" /> Editing collaborativo in tempo reale con chat</li>
            <li className="flex gap-3"><HardDrive className="size-5 shrink-0 text-indigo-400" /> Nessun account: i dati restano nel tuo browser</li>
          </ul>
        </div>
        <p className="text-sm text-zinc-500">© {new Date().getFullYear()} Codium</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <form onSubmit={start} className="w-full max-w-sm space-y-5">
          <div>
            <h2 className="text-2xl font-bold">Benvenuto in Codium</h2>
            <p className="mt-1 text-sm text-zinc-400">Scegli come presentarti. Potrai cambiare nome e modalità in qualsiasi momento.</p>
          </div>
          <Field label="Il tuo nome"><Input required autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Mario Rossi" maxLength={60} /></Field>
          <Field label="Uso Codium come">
            <div className="grid grid-cols-2 gap-2">
              {(['student', 'teacher'] as const).map((r) => (
                <button
                  type="button"
                  key={r}
                  onClick={() => setRole(r)}
                  className={`rounded-md border px-3 py-3 text-sm ${role === r ? 'border-indigo-500 bg-indigo-500/10 text-white' : 'border-zinc-700 text-zinc-400'}`}
                >
                  {r === 'student' ? 'Studente' : 'Docente'}
                </button>
              ))}
            </div>
          </Field>
          <Button type="submit" className="w-full" disabled={!name.trim()}>Inizia</Button>
          <p className="text-xs text-zinc-500">I dati sono salvati solo in questo browser. Dal profilo puoi esportare un backup.</p>
        </form>
      </div>
    </div>
  );
}
