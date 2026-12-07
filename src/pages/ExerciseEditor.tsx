import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Plus, Trash2, Wand2, Save, FlaskConical, EyeOff } from 'lucide-react';
import { getData, now, uid, update } from '../lib/store';
import type { Difficulty, Exercise, TestCase } from '../lib/types';
import { getLanguage } from '../lib/languages';
import { runCode } from '../lib/runners';
import { gradeCode, type GradeOutcome } from '../lib/grading';
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Select, Textarea } from '../components/ui';
import { useDialog } from '../components/dialogs';
import CodeEditor from '../components/CodeEditor';
import LanguageSelect from '../components/LanguageSelect';
import Markdown from '../components/Markdown';

const newTest = (n: number): TestCase => ({ id: uid(), name: `Test ${n}`, input: '', expected_output: '', is_hidden: false, weight: 1 });

const toLocalInput = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

const DEFAULT: Omit<Exercise, 'id' | 'classId' | 'createdAt' | 'updatedAt' | 'position'> = {
  title: '',
  description: '## Consegna\n\nScrivi un programma che legge un numero intero `n` e stampa la somma dei numeri da 1 a `n`.\n\n### Esempio\n\nInput:\n```\n5\n```\nOutput:\n```\n15\n```\n',
  language: 'python',
  starterCode: 'n = int(input())\n# scrivi qui la tua soluzione\n',
  solution: 'n = int(input())\nprint(n * (n + 1) // 2)\n',
  difficulty: 'easy',
  points: 100,
  dueAt: null,
  published: true,
  tests: [
    { ...newTest(1), input: '5', expected_output: '15' },
    { ...newTest(2), input: '1', expected_output: '1' },
    { ...newTest(3), input: '100', expected_output: '5050', is_hidden: true },
  ],
};

export default function ExerciseEditor() {
  const { classId: classIdParam, exerciseId } = useParams();
  const nav = useNavigate();
  const dlg = useDialog();
  const existing = exerciseId ? getData().exercises.find((e) => e.id === exerciseId) : undefined;
  const init = existing ?? DEFAULT;
  const classId = existing?.classId ?? classIdParam ?? '';
  const cls = getData().classes.find((c) => c.id === classId);

  const [title, setTitle] = useState(init.title);
  const [description, setDescription] = useState(init.description);
  const [language, setLanguage] = useState(init.language);
  const [difficulty, setDifficulty] = useState<Difficulty>(init.difficulty);
  const [points, setPoints] = useState(init.points);
  const [dueAt, setDueAt] = useState(toLocalInput(init.dueAt));
  const [published, setPublished] = useState(init.published);
  const [starter, setStarter] = useState(init.starterCode);
  const [solution, setSolution] = useState(init.solution ?? '');
  const [tests, setTests] = useState<TestCase[]>(init.tests.map((t) => ({ ...t })));
  const [codeTab, setCodeTab] = useState<'starter' | 'solution'>('starter');
  const [descTab, setDescTab] = useState<'edit' | 'preview'>('edit');
  const [busy, setBusy] = useState(false);
  const [check, setCheck] = useState<GradeOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!cls || cls.myRole !== 'teacher' || (exerciseId && !existing)) {
    return <div className="mx-auto max-w-3xl p-6"><Empty title="Esercizio non modificabile">Solo il docente della classe può creare o modificare esercizi.</Empty></div>;
  }

  const changeLanguage = async (l: string) => {
    setLanguage(l);
    if (await dlg.confirm('Sostituire il codice iniziale con il modello del nuovo linguaggio?')) {
      setStarter(getLanguage(l).template);
      setSolution('');
    }
  };

  const updTest = (id: string, patch: Partial<TestCase>) => setTests((ts) => ts.map((t) => (t.id === id ? { ...t, ...patch } : t)));

  const generateExpected = async () => {
    setBusy(true);
    setError(null);
    const out: TestCase[] = [];
    for (const t of tests) {
      const r = await runCode({ language, files: [{ name: getLanguage(language).mainFile, content: solution }], stdin: t.input, timeoutMs: 8000 });
      if (r.exitCode !== 0) {
        setError(`La soluzione fallisce su "${t.name}": ${r.stderr.slice(0, 300)}`);
        setBusy(false);
        return;
      }
      out.push({ ...t, expected_output: r.stdout.trimEnd() });
    }
    setTests(out);
    setBusy(false);
  };

  const verify = async () => {
    setBusy(true);
    setCheck(await gradeCode(language, solution, tests, points, undefined, true));
    setBusy(false);
  };

  const save = () => {
    if (!title.trim()) return setError('Inserisci un titolo.');
    const fields = {
      title: title.trim(), description, language, difficulty, points, published, starterCode: starter, solution, tests,
      dueAt: dueAt ? new Date(dueAt).toISOString() : null, updatedAt: now(),
    };
    update((d) => {
      if (existing) {
        d.exercises = d.exercises.map((e) => (e.id === existing.id ? { ...e, ...fields } : e));
      } else {
        const pos = Math.max(-1, ...d.exercises.filter((e) => e.classId === classId).map((e) => e.position)) + 1;
        d.exercises.push({ ...fields, id: uid(), classId, position: pos, createdAt: now() });
      }
    });
    nav(`/classes/${classId}`);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link to={`/classes/${classId}`} className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800" aria-label="Indietro"><ArrowLeft className="size-5" /></Link>
          <h1 className="text-2xl font-bold">{existing ? 'Modifica esercizio' : 'Nuovo esercizio'}</h1>
        </div>
        <Button onClick={save}><Save className="size-4" /> Salva</Button>
      </div>
      <ErrorBox error={error} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4 p-5">
          <Field label="Titolo"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Somma dei primi n numeri" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Linguaggio"><LanguageSelect value={language} onChange={changeLanguage} /></Field>
            <Field label="Difficoltà">
              <Select value={difficulty} onChange={(e) => setDifficulty(e.target.value as Difficulty)}>
                <option value="easy">Facile</option><option value="medium">Media</option><option value="hard">Difficile</option>
              </Select>
            </Field>
            <Field label="Punti"><Input type="number" min={0} value={points} onChange={(e) => setPoints(Math.max(0, Number(e.target.value)))} /></Field>
            <Field label="Scadenza"><Input type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} /></Field>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} className="size-4 accent-indigo-500" /> Pubblicato (incluso nel pacchetto per gli studenti)
          </label>
        </Card>

        <Card className="flex flex-col p-5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-medium text-zinc-300">Consegna (Markdown)</span>
            <div className="flex rounded-md bg-zinc-800 p-0.5 text-xs">
              {(['edit', 'preview'] as const).map((t) => (
                <button key={t} onClick={() => setDescTab(t)} className={`rounded px-2 py-1 ${descTab === t ? 'bg-zinc-700' : 'text-zinc-400'}`}>{t === 'edit' ? 'Modifica' : 'Anteprima'}</button>
              ))}
            </div>
          </div>
          {descTab === 'edit'
            ? <Textarea className="flex-1 font-mono" rows={12} value={description} onChange={(e) => setDescription(e.target.value)} />
            : <div className="flex-1 overflow-auto rounded-md border border-zinc-800 p-3"><Markdown>{description}</Markdown></div>}
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-1 border-b border-zinc-800 px-3 py-2">
          {(['starter', 'solution'] as const).map((t) => (
            <button key={t} onClick={() => setCodeTab(t)} className={`rounded px-3 py-1 text-sm ${codeTab === t ? 'bg-zinc-800 text-white' : 'text-zinc-400'}`}>
              {t === 'starter' ? 'Codice iniziale (studenti)' : 'Soluzione di riferimento (privata)'}
            </button>
          ))}
        </div>
        <div className="h-72">
          {codeTab === 'starter'
            ? <CodeEditor key="starter" path="exercise-starter" language={language} value={starter} onChange={setStarter} />
            : <CodeEditor key="solution" path="exercise-solution" language={language} value={solution} onChange={setSolution} />}
        </div>
      </Card>

      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold">Casi di test</h2>
            <p className="text-xs text-zinc-500">L’output del programma viene confrontato con quello atteso (spazi finali ignorati). I test nascosti non vengono inviati agli studenti.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={generateExpected} loading={busy} disabled={!solution}><Wand2 className="size-3.5" /> Genera output dalla soluzione</Button>
            <Button size="sm" variant="secondary" onClick={verify} loading={busy} disabled={!solution}><FlaskConical className="size-3.5" /> Verifica soluzione</Button>
            <Button size="sm" onClick={() => setTests((t) => [...t, newTest(t.length + 1)])}><Plus className="size-3.5" /> Aggiungi test</Button>
          </div>
        </div>
        {check && (
          <div className={`rounded-md px-3 py-2 text-sm ${check.status === 'passed' ? 'bg-emerald-950/60 text-emerald-300' : 'bg-red-950/60 text-red-300'}`}>
            La soluzione supera {check.passed}/{check.total} test ({check.score}/{points} punti).
          </div>
        )}
        {tests.length === 0 && <p className="text-sm text-zinc-500">Nessun test: senza test la consegna non può essere corretta automaticamente.</p>}
        {tests.map((t, i) => (
          <div key={t.id} className="rounded-lg border border-zinc-800 p-3">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Input className="max-w-52" value={t.name} onChange={(e) => updTest(t.id, { name: e.target.value })} aria-label="Nome del test" />
              <label className="flex items-center gap-1.5 text-xs text-zinc-400">
                Peso <Input type="number" min={1} className="w-16" value={t.weight} onChange={(e) => updTest(t.id, { weight: Math.max(1, Number(e.target.value)) })} />
              </label>
              <label className="flex items-center gap-1.5 text-xs text-zinc-400">
                <input type="checkbox" className="accent-indigo-500" checked={t.is_hidden} onChange={(e) => updTest(t.id, { is_hidden: e.target.checked })} />
                <EyeOff className="size-3" /> Nascosto
              </label>
              {check?.results[i] && <Badge color={check.results[i].passed ? 'green' : 'red'}>{check.results[i].passed ? 'OK' : 'Fallito'}</Badge>}
              <Button size="sm" variant="ghost" className="ml-auto" title="Elimina test" onClick={() => setTests((ts) => ts.filter((x) => x.id !== t.id))}><Trash2 className="size-3.5 text-red-400" /></Button>
            </div>
            <div className="grid gap-2 md:grid-cols-2">
              <Textarea rows={3} className="font-mono text-xs" placeholder="Input (stdin)" value={t.input} onChange={(e) => updTest(t.id, { input: e.target.value })} />
              <Textarea rows={3} className="font-mono text-xs" placeholder="Output atteso" value={t.expected_output} onChange={(e) => updTest(t.id, { expected_output: e.target.value })} />
            </div>
          </div>
        ))}
      </Card>
    </div>
  );
}
