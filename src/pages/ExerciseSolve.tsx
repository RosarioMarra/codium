import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Play, Send, RotateCcw, CheckCircle2, XCircle, Pencil, ClipboardCheck, EyeOff, MessageSquare } from 'lucide-react';
import type { OnMount } from '@monaco-editor/react';
import { supabase, errMsg } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import type { Exercise, Submission, TestCase, TestResult } from '../lib/types';
import { getLanguage } from '../lib/languages';
import { runCode, type RunResult } from '../lib/runners';
import { gradeCode } from '../lib/grading';
import { Badge, Button, DIFFICULTY_COLOR, DIFFICULTY_LABEL, ErrorBox, Spinner, formatDate } from '../components/ui';
import CodeEditor from '../components/CodeEditor';
import OutputPanel from '../components/OutputPanel';
import Markdown from '../components/Markdown';

type LeftTab = 'desc' | 'results' | 'history';

export default function ExerciseSolve() {
  const { exerciseId } = useParams();
  const { session } = useAuth();
  const uid = session!.user.id;
  const draftKey = `codium:draft:${exerciseId}:${uid}`;
  const [ex, setEx] = useState<Exercise | null>(null);
  const [tests, setTests] = useState<TestCase[]>([]);
  const [isTeacher, setIsTeacher] = useState(false);
  const [code, setCode] = useState('');
  const [stdin, setStdin] = useState('');
  const [result, setResult] = useState<RunResult | null>(null);
  const [running, setRunning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [progress, setProgress] = useState('');
  const [results, setResults] = useState<TestResult[] | null>(null);
  const [history, setHistory] = useState<Submission[]>([]);
  const [tab, setTab] = useState<LeftTab>('desc');
  const [error, setError] = useState<string | null>(null);
  const runRef = useRef<() => void>(() => {});

  const loadHistory = useCallback(async () => {
    const { data } = await supabase.from('submissions').select('*').eq('exercise_id', exerciseId).eq('user_id', uid).order('created_at', { ascending: false });
    setHistory((data as Submission[]) ?? []);
  }, [exerciseId, uid]);

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.from('exercises').select('*').eq('id', exerciseId).maybeSingle();
      if (error || !data) return setError(error ? errMsg(error) : 'Esercizio non trovato.');
      const e = data as Exercise;
      setEx(e);
      setCode(localStorage.getItem(draftKey) ?? e.starter_code);
      const [{ data: tc }, { data: mem }] = await Promise.all([
        supabase.from('test_cases').select('*').eq('exercise_id', exerciseId).order('position'),
        supabase.from('class_members').select('role').eq('class_id', e.class_id).eq('user_id', uid).maybeSingle(),
      ]);
      const list = (tc as TestCase[]) ?? [];
      setTests(list);
      setStdin(list.find((t) => !t.is_hidden)?.input ?? '');
      setIsTeacher(mem?.role === 'teacher');
      void loadHistory();
    })();
  }, [exerciseId, draftKey, uid, loadHistory]);

  useEffect(() => {
    if (!ex) return;
    const t = setTimeout(() => localStorage.setItem(draftKey, code), 400);
    return () => clearTimeout(t);
  }, [code, draftKey, ex]);

  const run = async () => {
    if (!ex) return;
    setRunning(true);
    setResult(await runCode({ language: ex.language, files: [{ name: getLanguage(ex.language).mainFile, content: code }], stdin }));
    setRunning(false);
  };
  runRef.current = run;

  const submit = async () => {
    if (!ex) return;
    setSubmitting(true);
    setError(null);
    setTab('results');
    try {
      const g = await gradeCode(ex.language, code, tests, ex.points, (d, t) => setProgress(`${d}/${t}`));
      setResults(g.results);
      const { error } = await supabase.from('submissions').insert({
        exercise_id: ex.id, user_id: uid, language: ex.language, code, status: g.status,
        passed_tests: g.passed, total_tests: g.total, score: g.score, results: g.results,
      });
      if (error) throw error;
      void loadHistory();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setSubmitting(false);
      setProgress('');
    }
  };

  const onMount: OnMount = (editor, monaco) => {
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => runRef.current());
  };

  if (error && !ex) return <div className="mx-auto max-w-3xl p-6"><ErrorBox error={error} /></div>;
  if (!ex) return <Spinner />;
  const lastPassed = results ? results.filter((r) => r.passed).length : 0;
  const best = history.reduce<number | null>((m, s) => Math.max(m ?? 0, s.grade ?? s.score), null);

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-zinc-800 px-4 py-2">
        <Link to={`/classes/${ex.class_id}`} className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800"><ArrowLeft className="size-4" /></Link>
        <h1 className="font-semibold">{ex.title}</h1>
        <Badge color="blue">{getLanguage(ex.language).label}</Badge>
        <Badge color={DIFFICULTY_COLOR[ex.difficulty]}>{DIFFICULTY_LABEL[ex.difficulty]}</Badge>
        {best !== null && <Badge color="indigo">Miglior punteggio {best}/{ex.points}</Badge>}
        <div className="ml-auto flex items-center gap-2">
          {isTeacher && (
            <>
              <Link to={`/exercises/${ex.id}/edit`}><Button size="sm" variant="ghost"><Pencil className="size-3.5" /> Modifica</Button></Link>
              <Link to={`/exercises/${ex.id}/submissions`}><Button size="sm" variant="ghost"><ClipboardCheck className="size-3.5" /> Consegne</Button></Link>
            </>
          )}
          <Button size="sm" variant="ghost" title="Ripristina codice iniziale" onClick={() => confirm('Ripristinare il codice iniziale?') && setCode(ex.starter_code)}><RotateCcw className="size-3.5" /></Button>
          <Button size="sm" variant="secondary" onClick={run} loading={running}><Play className="size-3.5" /> Esegui</Button>
          <Button size="sm" variant="success" onClick={submit} loading={submitting}>
            <Send className="size-3.5" /> {submitting ? `Correzione ${progress}` : 'Consegna'}
          </Button>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(320px,2fr)_3fr]">
        <aside className="flex min-h-0 flex-col border-r border-zinc-800">
          <div className="flex shrink-0 gap-1 border-b border-zinc-800 px-2 pt-1 text-sm">
            {([['desc', 'Consegna'], ['results', 'Risultati'], ['history', `Storico (${history.length})`]] as const).map(([id, l]) => (
              <button key={id} onClick={() => setTab(id)} className={`border-b-2 px-3 py-2 ${tab === id ? 'border-indigo-500 text-white' : 'border-transparent text-zinc-400'}`}>{l}</button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-auto p-4">
            {tab === 'desc' && (
              <div className="space-y-5">
                <Markdown>{ex.description}</Markdown>
                {ex.due_at && <p className="text-xs text-zinc-500">Scadenza: {formatDate(ex.due_at)}</p>}
                <div className="space-y-2">
                  <h3 className="text-sm font-semibold">Esempi di test</h3>
                  {tests.filter((t) => !t.is_hidden).map((t) => (
                    <button key={t.id} onClick={() => setStdin(t.input)} className="block w-full rounded-lg border border-zinc-800 p-3 text-left hover:border-zinc-600" title="Usa questo input">
                      <p className="mb-1 text-xs font-medium text-zinc-400">{t.name}</p>
                      <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                        <pre className="overflow-auto rounded bg-zinc-950 p-2">{t.input || '(vuoto)'}</pre>
                        <pre className="overflow-auto rounded bg-zinc-950 p-2 text-emerald-300">{t.expected_output}</pre>
                      </div>
                    </button>
                  ))}
                  {tests.some((t) => t.is_hidden) && (
                    <p className="flex items-center gap-1 text-xs text-zinc-500"><EyeOff className="size-3" /> Il docente può verificare la consegna anche con test nascosti.</p>
                  )}
                </div>
              </div>
            )}
            {tab === 'results' && (
              <div className="space-y-3">
                <ErrorBox error={error} />
                {!results && !submitting && <p className="text-sm text-zinc-500">Premi “Consegna” per eseguire i test e inviare la soluzione.</p>}
                {submitting && <Spinner label={`Esecuzione test ${progress}…`} />}
                {results && !submitting && (
                  <>
                    <div className={`rounded-lg p-3 text-sm font-medium ${lastPassed === results.length ? 'bg-emerald-950/60 text-emerald-300' : 'bg-red-950/60 text-red-300'}`}>
                      {lastPassed === results.length ? '🎉 Tutti i test superati!' : `${lastPassed}/${results.length} test superati`}
                    </div>
                    {results.map((r, i) => <ResultCard key={i} r={r} />)}
                  </>
                )}
              </div>
            )}
            {tab === 'history' && (
              <div className="space-y-2">
                {history.length === 0 && <p className="text-sm text-zinc-500">Nessuna consegna.</p>}
                {history.map((s) => (
                  <div key={s.id} className="rounded-lg border border-zinc-800 p-3 text-sm">
                    <div className="flex items-center gap-2">
                      {s.status === 'passed' ? <CheckCircle2 className="size-4 text-emerald-400" /> : <XCircle className="size-4 text-red-400" />}
                      <span>{s.passed_tests}/{s.total_tests} test</span>
                      <span className="font-semibold">{s.grade ?? s.score}/{ex.points}</span>
                      {s.grade !== null && <Badge color="indigo">Valutato</Badge>}
                      <span className="ml-auto text-xs text-zinc-500">{formatDate(s.created_at)}</span>
                    </div>
                    {s.feedback && (
                      <div className="mt-2 flex gap-2 rounded bg-indigo-950/40 p-2 text-xs text-indigo-200"><MessageSquare className="size-3.5 shrink-0" /> {s.feedback}</div>
                    )}
                    <Button size="sm" variant="ghost" className="mt-1" onClick={() => confirm('Caricare questo codice nell’editor?') && setCode(s.code)}>Ripristina questo codice</Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>

        <section className="grid min-h-0 grid-rows-[1fr_220px]">
          <div className="min-h-0"><CodeEditor path={`ex-${ex.id}`} language={ex.language} value={code} onChange={setCode} onMount={onMount} /></div>
          <div className="grid min-h-0 grid-cols-[1fr_2fr] border-t border-zinc-800">
            <div className="flex min-h-0 flex-col border-r border-zinc-800">
              <div className="border-b border-zinc-800 px-3 py-1.5 text-xs text-zinc-400">Input (stdin)</div>
              <textarea value={stdin} onChange={(e) => setStdin(e.target.value)} className="flex-1 resize-none bg-zinc-950 p-3 font-mono text-[13px] outline-none" spellCheck={false} />
            </div>
            <OutputPanel result={result} running={running} />
          </div>
        </section>
      </div>
    </div>
  );
}

export function ResultCard({ r }: { r: TestResult }) {
  return (
    <div className={`rounded-lg border p-3 text-sm ${r.passed ? 'border-emerald-900' : 'border-red-900'}`}>
      <div className="flex items-center gap-2">
        {r.passed ? <CheckCircle2 className="size-4 text-emerald-400" /> : <XCircle className="size-4 text-red-400" />}
        <span className="font-medium">{r.name}</span>
        {r.hidden && <Badge><EyeOff className="size-3" /> nascosto</Badge>}
        <span className="ml-auto text-xs text-zinc-500">{r.timeMs} ms</span>
      </div>
      {!r.hidden && !r.passed && (
        <div className="mt-2 grid gap-2 font-mono text-xs md:grid-cols-2">
          <div><p className="mb-1 text-zinc-500">Atteso</p><pre className="overflow-auto rounded bg-zinc-950 p-2 text-emerald-300">{r.expected}</pre></div>
          <div><p className="mb-1 text-zinc-500">Ottenuto</p><pre className="overflow-auto rounded bg-zinc-950 p-2 text-red-300">{r.actual || '(nessun output)'}</pre></div>
        </div>
      )}
      {r.stderr && !r.passed && <pre className="mt-2 overflow-auto rounded bg-zinc-950 p-2 font-mono text-xs text-red-400">{r.stderr}</pre>}
    </div>
  );
}
