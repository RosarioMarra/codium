import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, XCircle, Circle, FlaskConical, Save, Download } from 'lucide-react';
import { supabase, errMsg } from '../lib/supabase';
import type { ClassMember, Exercise, Submission, TestCase, TestResult } from '../lib/types';
import { gradeCode } from '../lib/grading';
import { Avatar, Badge, Button, ErrorBox, Input, Spinner, Textarea, formatDate } from '../components/ui';
import CodeEditor from '../components/CodeEditor';
import { ResultCard } from './ExerciseSolve';

export default function SubmissionsReview() {
  const { exerciseId } = useParams();
  const [ex, setEx] = useState<Exercise | null>(null);
  const [students, setStudents] = useState<ClassMember[]>([]);
  const [subs, setSubs] = useState<Submission[]>([]);
  const [tests, setTests] = useState<TestCase[]>([]);
  const [selUser, setSelUser] = useState<string | null>(null);
  const [selSub, setSelSub] = useState<Submission | null>(null);
  const [rerun, setRerun] = useState<TestResult[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [grade, setGrade] = useState('');
  const [feedback, setFeedback] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('exercises').select('*').eq('id', exerciseId).single();
    if (error) return setError(errMsg(error));
    const e = data as Exercise;
    setEx(e);
    const [m, s, t] = await Promise.all([
      supabase.from('class_members').select('*, profiles(*)').eq('class_id', e.class_id).eq('role', 'student'),
      supabase.from('submissions').select('*').eq('exercise_id', e.id).order('created_at', { ascending: false }),
      supabase.from('test_cases').select('*').eq('exercise_id', e.id).order('position'),
    ]);
    setStudents((m.data as ClassMember[]) ?? []);
    setSubs((s.data as Submission[]) ?? []);
    setTests((t.data as TestCase[]) ?? []);
  }, [exerciseId]);

  useEffect(() => {
    void load();
  }, [load]);

  const byUser = useMemo(() => {
    const map: Record<string, Submission[]> = {};
    for (const s of subs) (map[s.user_id] ??= []).push(s);
    return map;
  }, [subs]);

  const pick = (s: Submission) => {
    setSelSub(s);
    setRerun(null);
    setGrade(s.grade?.toString() ?? '');
    setFeedback(s.feedback ?? '');
  };

  const doRerun = async () => {
    if (!selSub || !ex) return;
    setBusy(true);
    const g = await gradeCode(selSub.language, selSub.code, tests, ex.points, undefined, true);
    setRerun(g.results);
    if (!grade) setGrade(String(g.score));
    setBusy(false);
  };

  const saveGrade = async () => {
    if (!selSub) return;
    setSaving(true);
    setError(null);
    const { error } = await supabase
      .from('submissions')
      .update({ grade: grade === '' ? null : Number(grade), feedback: feedback || null })
      .eq('id', selSub.id);
    setSaving(false);
    if (error) return setError(errMsg(error));
    await load();
  };

  const exportCsv = () => {
    if (!ex) return;
    const rows = [['username', 'nome', 'consegne', 'miglior_punteggio', 'voto', 'ultima_consegna']];
    for (const st of students) {
      const list = byUser[st.user_id] ?? [];
      const bestScore = list.length ? Math.max(...list.map((s) => s.score)) : '';
      const graded = list.find((s) => s.grade !== null)?.grade ?? '';
      rows.push([st.profiles?.username ?? '', st.profiles?.full_name ?? '', String(list.length), String(bestScore), String(graded), list[0]?.created_at ?? '']);
    }
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = `${ex.title.replace(/\W+/g, '_')}_consegne.csv`;
    a.click();
  };

  if (!ex) return error ? <div className="p-6"><ErrorBox error={error} /></div> : <Spinner />;
  const userSubs = selUser ? byUser[selUser] ?? [] : [];
  const delivered = students.filter((s) => byUser[s.user_id]?.length).length;

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center gap-3 border-b border-zinc-800 px-4 py-2">
        <Link to={`/classes/${ex.class_id}`} className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800"><ArrowLeft className="size-4" /></Link>
        <h1 className="font-semibold">Consegne · {ex.title}</h1>
        <Badge>{delivered}/{students.length} hanno consegnato</Badge>
        <Button size="sm" variant="secondary" className="ml-auto" onClick={exportCsv}><Download className="size-3.5" /> Esporta CSV</Button>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-[260px_1fr]">
        <aside className="overflow-auto border-r border-zinc-800">
          {students.map((st) => {
            const list = byUser[st.user_id] ?? [];
            const passed = list.some((s) => s.status === 'passed');
            return (
              <button
                key={st.user_id}
                onClick={() => { setSelUser(st.user_id); if (list[0]) pick(list[0]); else setSelSub(null); }}
                className={`flex w-full items-center gap-2 border-b border-zinc-900 px-3 py-2.5 text-left text-sm hover:bg-zinc-900 ${selUser === st.user_id ? 'bg-zinc-900' : ''}`}
              >
                {!list.length ? <Circle className="size-4 text-zinc-600" /> : passed ? <CheckCircle2 className="size-4 text-emerald-400" /> : <XCircle className="size-4 text-amber-400" />}
                <Avatar name={st.profiles?.full_name || st.profiles?.username || '?'} size={22} />
                <span className="flex-1 truncate">{st.profiles?.full_name || st.profiles?.username}</span>
                {list.length > 0 && <span className="text-xs text-zinc-500">{Math.max(...list.map((s) => s.grade ?? s.score))}</span>}
              </button>
            );
          })}
          {students.length === 0 && <p className="p-4 text-sm text-zinc-500">Nessuno studente nella classe.</p>}
        </aside>

        <section className="min-h-0 overflow-auto">
          {!selUser ? (
            <p className="p-10 text-center text-zinc-500">Seleziona uno studente.</p>
          ) : !selSub ? (
            <p className="p-10 text-center text-zinc-500">Nessuna consegna per questo studente.</p>
          ) : (
            <div className="grid gap-4 p-4 xl:grid-cols-[1fr_380px]">
              <div className="space-y-3">
                <div className="flex flex-wrap gap-1">
                  {userSubs.map((s, i) => (
                    <button key={s.id} onClick={() => pick(s)} className={`rounded px-2 py-1 text-xs ${selSub.id === s.id ? 'bg-indigo-600' : 'bg-zinc-800 text-zinc-400'}`}>
                      #{userSubs.length - i} · {s.passed_tests}/{s.total_tests}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-zinc-500">Consegnato il {formatDate(selSub.created_at)}</p>
                <div className="h-[420px] overflow-hidden rounded-lg border border-zinc-800">
                  <CodeEditor key={selSub.id} path={`sub-${selSub.id}`} language={selSub.language} value={selSub.code} readOnly />
                </div>
              </div>
              <div className="space-y-4">
                <div className="space-y-2 rounded-lg border border-zinc-800 p-4">
                  <h3 className="font-semibold">Valutazione</h3>
                  <p className="text-sm text-zinc-400">Punteggio automatico: <b className="text-white">{selSub.score}/{ex.points}</b></p>
                  <label className="block text-sm">Voto finale (sovrascrive il punteggio)
                    <Input type="number" min={0} max={ex.points} value={grade} onChange={(e) => setGrade(e.target.value)} className="mt-1" />
                  </label>
                  <Textarea rows={4} placeholder="Feedback per lo studente…" value={feedback} onChange={(e) => setFeedback(e.target.value)} />
                  <ErrorBox error={error} />
                  <div className="flex gap-2">
                    <Button onClick={saveGrade} loading={saving}><Save className="size-4" /> Salva</Button>
                    <Button variant="secondary" onClick={doRerun} loading={busy}><FlaskConical className="size-4" /> Riesegui tutti i test</Button>
                  </div>
                </div>
                <div className="space-y-2">
                  <h3 className="text-sm font-semibold">{rerun ? 'Risultati riesecuzione (inclusi test nascosti)' : 'Risultati della consegna'}</h3>
                  {(rerun ?? selSub.results).map((r, i) => <ResultCard key={i} r={{ ...r, hidden: rerun ? false : r.hidden }} />)}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
