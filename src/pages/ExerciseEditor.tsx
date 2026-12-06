import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Plus, Trash2, Wand2, Save, FlaskConical, EyeOff } from 'lucide-react';
import { supabase, errMsg } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import type { Difficulty, Exercise, TestCase } from '../lib/types';
import { getLanguage } from '../lib/languages';
import { runCode } from '../lib/runners';
import { gradeCode, type GradeOutcome } from '../lib/grading';
import { Badge, Button, Card, ErrorBox, Field, Input, Select, Spinner, Textarea } from '../components/ui';
import CodeEditor from '../components/CodeEditor';
import LanguageSelect from '../components/LanguageSelect';
import Markdown from '../components/Markdown';

type DraftTest = Omit<TestCase, 'id' | 'exercise_id' | 'position'> & { key: string };
const newTest = (n: number): DraftTest => ({ key: crypto.randomUUID(), name: `Test ${n}`, input: '', expected_output: '', is_hidden: false, weight: 1 });

const toLocalInput = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

export default function ExerciseEditor() {
  const { classId: classIdParam, exerciseId } = useParams();
  const { session } = useAuth();
  const nav = useNavigate();
  const [loading, setLoading] = useState(!!exerciseId);
  const [classId, setClassId] = useState(classIdParam ?? '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('## Descrizione\n\nScrivi un programma che legge un numero intero `n` e stampa la somma dei numeri da 1 a `n`.\n\n### Esempio\n\nInput:\n```\n5\n```\nOutput:\n```\n15\n```\n');
  const [language, setLanguage] = useState('python');
  const [difficulty, setDifficulty] = useState<Difficulty>('easy');
  const [points, setPoints] = useState(100);
  const [dueAt, setDueAt] = useState('');
  const [published, setPublished] = useState(true);
  const [starter, setStarter] = useState('n = int(input())\n# scrivi qui la tua soluzione\n');
  const [solution, setSolution] = useState('n = int(input())\nprint(n * (n + 1) // 2)\n');
  const [tests, setTests] = useState<DraftTest[]>([
    { ...newTest(1), input: '5', expected_output: '15' },
    { ...newTest(2), input: '1', expected_output: '1' },
    { ...newTest(3), input: '100', expected_output: '5050', is_hidden: true },
  ]);
  const [codeTab, setCodeTab] = useState<'starter' | 'solution'>('starter');
  const [descTab, setDescTab] = useState<'edit' | 'preview'>('edit');
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [check, setCheck] = useState<GradeOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!exerciseId) return;
    (async () => {
      const { data: ex, error } = await supabase.from('exercises').select('*').eq('id', exerciseId).single();
      if (error) { setError(errMsg(error)); setLoading(false); return; }
      const e = ex as Exercise;
      setClassId(e.class_id); setTitle(e.title); setDescription(e.description); setLanguage(e.language);
      setDifficulty(e.difficulty); setPoints(e.points); setDueAt(toLocalInput(e.due_at)); setPublished(e.published); setStarter(e.starter_code);
      const [{ data: sol }, { data: tc }] = await Promise.all([
        supabase.from('exercise_solutions').select('code').eq('exercise_id', exerciseId).maybeSingle(),
        supabase.from('test_cases').select('*').eq('exercise_id', exerciseId).order('position'),
      ]);
      setSolution(sol?.code ?? '');
      setTests(((tc as TestCase[]) ?? []).map((t) => ({ key: t.id, name: t.name, input: t.input, expected_output: t.expected_output, is_hidden: t.is_hidden, weight: t.weight })));
      setLoading(false);
    })();
  }, [exerciseId]);

  const changeLanguage = (l: string) => {
    if (!exerciseId && confirm('Sostituire il codice iniziale con il modello del nuovo linguaggio?')) {
      setStarter(getLanguage(l).template);
      setSolution('');
    }
    setLanguage(l);
  };

  const updTest = (key: string, patch: Partial<DraftTest>) => setTests((ts) => ts.map((t) => (t.key === key ? { ...t, ...patch } : t)));

  const generateExpected = async () => {
    setBusy(true);
    setError(null);
    const out: DraftTest[] = [];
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
    setCheck(await gradeCode(language, solution, tests.map((t, i) => ({ ...t, id: t.key, exercise_id: '', position: i })), points));
    setBusy(false);
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const payload = {
        class_id: classId, title, description, language, difficulty, points,
        due_at: dueAt ? new Date(dueAt).toISOString() : null, published, starter_code: starter,
      };
      let id = exerciseId;
      if (id) {
        const { error } = await supabase.from('exercises').update(payload).eq('id', id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from('exercises').insert({ ...payload, created_by: session!.user.id }).select('id').single();
        if (error) throw error;
        id = data.id;
      }
      const s = await supabase.from('exercise_solutions').upsert({ exercise_id: id, code: solution, updated_at: new Date().toISOString() });
      if (s.error) throw s.error;
      const d = await supabase.from('test_cases').delete().eq('exercise_id', id);
      if (d.error) throw d.error;
      if (tests.length) {
        const ins = await supabase.from('test_cases').insert(
          tests.map((t, i) => ({ exercise_id: id, name: t.name, input: t.input, expected_output: t.expected_output, is_hidden: t.is_hidden, weight: t.weight, position: i })),
        );
        if (ins.error) throw ins.error;
      }
      nav(`/classes/${classId}`);
    } catch (ex) {
      setError(errMsg(ex));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Spinner />;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link to={`/classes/${classId}`} className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800"><ArrowLeft className="size-5" /></Link>
          <h1 className="text-2xl font-bold">{exerciseId ? 'Modifica esercizio' : 'Nuovo esercizio'}</h1>
        </div>
        <Button onClick={save} loading={saving} disabled={!title}><Save className="size-4" /> Salva</Button>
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
            <Field label="Punti"><Input type="number" min={0} value={points} onChange={(e) => setPoints(Number(e.target.value))} /></Field>
            <Field label="Scadenza"><Input type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} /></Field>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} className="accent-indigo-500" /> Pubblicato (visibile agli studenti)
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
        <div className="flex items-center gap-1 border-b border-zinc-800 px-3 py-2">
          {(['starter', 'solution'] as const).map((t) => (
            <button key={t} onClick={() => setCodeTab(t)} className={`rounded px-3 py-1 text-sm ${codeTab === t ? 'bg-zinc-800 text-white' : 'text-zinc-400'}`}>
              {t === 'starter' ? 'Codice iniziale (studenti)' : 'Soluzione di riferimento (privata)'}
            </button>
          ))}
        </div>
        <div className="h-72">
          {codeTab === 'starter'
            ? <CodeEditor key="starter" path="starter" language={language} value={starter} onChange={setStarter} />
            : <CodeEditor key="solution" path="solution" language={language} value={solution} onChange={setSolution} />}
        </div>
      </Card>

      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold">Casi di test</h2>
            <p className="text-xs text-zinc-500">L’output del programma viene confrontato con quello atteso (spazi finali ignorati). I test nascosti non sono visibili agli studenti.</p>
          </div>
          <div className="flex gap-2">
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
        {tests.map((t, i) => (
          <div key={t.key} className="rounded-lg border border-zinc-800 p-3">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Input className="max-w-52" value={t.name} onChange={(e) => updTest(t.key, { name: e.target.value })} />
              <label className="flex items-center gap-1.5 text-xs text-zinc-400">
                Peso <Input type="number" min={1} className="w-16" value={t.weight} onChange={(e) => updTest(t.key, { weight: Math.max(1, Number(e.target.value)) })} />
              </label>
              <label className="flex items-center gap-1.5 text-xs text-zinc-400">
                <input type="checkbox" className="accent-indigo-500" checked={t.is_hidden} onChange={(e) => updTest(t.key, { is_hidden: e.target.checked })} />
                <EyeOff className="size-3" /> Nascosto
              </label>
              {check?.results[i] && <Badge color={check.results[i].passed ? 'green' : 'red'}>{check.results[i].passed ? 'OK' : 'Fallito'}</Badge>}
              <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setTests((ts) => ts.filter((x) => x.key !== t.key))}><Trash2 className="size-3.5 text-red-400" /></Button>
            </div>
            <div className="grid gap-2 md:grid-cols-2">
              <Textarea rows={3} className="font-mono text-xs" placeholder="Input (stdin)" value={t.input} onChange={(e) => updTest(t.key, { input: e.target.value })} />
              <Textarea rows={3} className="font-mono text-xs" placeholder="Output atteso" value={t.expected_output} onChange={(e) => updTest(t.key, { expected_output: e.target.value })} />
            </div>
          </div>
        ))}
      </Card>
    </div>
  );
}
