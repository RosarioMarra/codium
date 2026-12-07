import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, XCircle, FlaskConical, Save, FileSpreadsheet, Upload } from 'lucide-react';
import { now, update, useData } from '../lib/store';
import { importPackage } from '../lib/share';
import type { Submission, TestResult } from '../lib/types';
import { gradeCode } from '../lib/grading';
import { Avatar, Badge, Button, Empty, Input, Textarea, formatDate } from '../components/ui';
import { ExportModal, ImportModal, useDialog } from '../components/dialogs';
import CodeEditor from '../components/CodeEditor';
import { ResultCard } from './ExerciseSolve';

export default function SubmissionsReview() {
  const { exerciseId } = useParams();
  const exercises = useData((d) => d.exercises);
  const classes = useData((d) => d.classes);
  const allSubs = useData((d) => d.submissions);
  const me = useData((d) => d.profile)!;
  const dlg = useDialog();
  const ex = exercises.find((e) => e.id === exerciseId);
  const cls = classes.find((c) => c.id === ex?.classId);

  const [selUser, setSelUser] = useState<string | null>(null);
  const [selId, setSelId] = useState<string | null>(null);
  const [rerun, setRerun] = useState<TestResult[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [grade, setGrade] = useState('');
  const [feedback, setFeedback] = useState('');
  const [savedMsg, setSavedMsg] = useState(false);
  const [csv, setCsv] = useState<string | null>(null);
  const [showImport, setShowImport] = useState(false);

  const subs = useMemo(
    () => allSubs.filter((s) => s.exerciseId === exerciseId && s.studentId !== me.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [allSubs, exerciseId, me.id],
  );
  const students = useMemo(() => {
    const m = new Map<string, { id: string; name: string; list: Submission[] }>();
    for (const s of subs) {
      if (!m.has(s.studentId)) m.set(s.studentId, { id: s.studentId, name: s.studentName, list: [] });
      m.get(s.studentId)!.list.push(s);
    }
    return [...m.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [subs]);

  if (!ex || !cls || cls.myRole !== 'teacher') return <div className="mx-auto max-w-3xl p-6"><Empty title="Pagina riservata al docente della classe" /></div>;

  const sel = subs.find((s) => s.id === selId) ?? null;
  const userSubs = students.find((s) => s.id === selUser)?.list ?? [];

  const pick = (s: Submission) => {
    setSelId(s.id);
    setRerun(null);
    setGrade(s.grade?.toString() ?? '');
    setFeedback(s.feedback ?? '');
  };

  const doRerun = async () => {
    if (!sel) return;
    setBusy(true);
    const g = await gradeCode(sel.language, sel.code, ex.tests, ex.points, undefined, true);
    setRerun(g.results);
    if (!grade) setGrade(String(g.score));
    setBusy(false);
  };

  const saveGrade = () => {
    if (!sel) return;
    update((d) => {
      d.submissions = d.submissions.map((s) =>
        s.id === sel.id ? { ...s, grade: grade === '' ? null : Math.min(ex.points, Math.max(0, Number(grade))), feedback: feedback.trim() || null, gradedAt: now() } : s,
      );
    });
    setSavedMsg(true);
    setTimeout(() => setSavedMsg(false), 1500);
  };

  const buildCsv = () => {
    const rows = [['studente', 'consegne', 'test_superati', 'punteggio_auto', 'voto', 'feedback', 'ultima_consegna']];
    for (const st of students) {
      const best = st.list.reduce((a, b) => ((b.grade ?? b.score) > (a.grade ?? a.score) ? b : a));
      rows.push([st.name, String(st.list.length), `${best.passed}/${best.total}`, String(best.score), best.grade?.toString() ?? '', best.feedback ?? '', st.list[0].createdAt]);
    }
    return rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n');
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-zinc-800 px-4 py-2">
        <Link to={`/classes/${ex.classId}`} className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800" aria-label="Indietro"><ArrowLeft className="size-4" /></Link>
        <h1 className="font-semibold">Consegne · {ex.title}</h1>
        <Badge>{students.length} studenti</Badge>
        <div className="ml-auto flex gap-2">
          <Button size="sm" variant="secondary" onClick={() => setShowImport(true)}><Upload className="size-3.5" /> Importa consegne</Button>
          <Button size="sm" variant="secondary" onClick={() => setCsv(buildCsv())} disabled={!students.length}><FileSpreadsheet className="size-3.5" /> Esporta CSV</Button>
        </div>
      </div>
      {students.length === 0 ? (
        <div className="p-6">
          <Empty title="Nessuna consegna">Gli studenti esportano le consegne dalla scheda Condivisione della classe; tu le importi con “Importa consegne”.</Empty>
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-[minmax(180px,240px)_1fr]">
          <aside className="overflow-auto border-r border-zinc-800">
            {students.map((st) => {
              const passed = st.list.some((s) => s.status === 'passed');
              const best = Math.max(...st.list.map((s) => s.grade ?? s.score));
              return (
                <button
                  key={st.id}
                  onClick={() => { setSelUser(st.id); pick(st.list[0]); }}
                  className={`flex w-full items-center gap-2 border-b border-zinc-900 px-3 py-2.5 text-left text-sm hover:bg-zinc-900 ${selUser === st.id ? 'bg-zinc-900' : ''}`}
                >
                  {passed ? <CheckCircle2 className="size-4 shrink-0 text-emerald-400" /> : <XCircle className="size-4 shrink-0 text-amber-400" />}
                  <Avatar name={st.name} size={22} />
                  <span className="flex-1 truncate">{st.name}</span>
                  <span className="text-xs text-zinc-500">{best}</span>
                </button>
              );
            })}
          </aside>

          <section className="min-h-0 overflow-auto">
            {!sel ? (
              <p className="p-10 text-center text-zinc-500">Seleziona uno studente.</p>
            ) : (
              <div className="grid gap-4 p-4 xl:grid-cols-[1fr_380px]">
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-1">
                    {userSubs.map((s, i) => (
                      <button key={s.id} onClick={() => pick(s)} className={`rounded px-2 py-1 text-xs ${sel.id === s.id ? 'bg-indigo-600' : 'bg-zinc-800 text-zinc-400'}`}>
                        #{userSubs.length - i} · {s.passed}/{s.total}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-zinc-500">Consegnato il {formatDate(sel.createdAt)}</p>
                  <div className="h-[420px] overflow-hidden rounded-lg border border-zinc-800">
                    <CodeEditor key={sel.id} path={`submission-${sel.id}`} language={sel.language} value={sel.code} readOnly />
                  </div>
                </div>
                <div className="space-y-4">
                  <div className="space-y-2 rounded-lg border border-zinc-800 p-4">
                    <h3 className="font-semibold">Valutazione</h3>
                    <p className="text-sm text-zinc-400">Punteggio automatico (calcolato dallo studente): <b className="text-white">{sel.score}/{ex.points}</b></p>
                    <label className="block text-sm">Voto finale (sovrascrive il punteggio)
                      <Input type="number" min={0} max={ex.points} value={grade} onChange={(e) => setGrade(e.target.value)} className="mt-1" />
                    </label>
                    <Textarea rows={4} placeholder="Feedback per lo studente…" value={feedback} onChange={(e) => setFeedback(e.target.value)} />
                    <div className="flex flex-wrap gap-2">
                      <Button onClick={saveGrade}><Save className="size-4" /> {savedMsg ? 'Salvato!' : 'Salva'}</Button>
                      <Button variant="secondary" onClick={doRerun} loading={busy}><FlaskConical className="size-4" /> Riesegui tutti i test</Button>
                    </div>
                    <p className="text-xs text-zinc-500">La riesecuzione usa anche i test nascosti e conferma il punteggio in modo affidabile.</p>
                  </div>
                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold">{rerun ? 'Risultati riesecuzione (inclusi test nascosti)' : 'Risultati della consegna'}</h3>
                    {(rerun ?? sel.results).map((r, i) => <ResultCard key={i} r={r} />)}
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>
      )}
      {csv !== null && (
        <ExportModal open onClose={() => setCsv(null)} title="Esporta CSV" description="Copia nel foglio di calcolo oppure salva il file." text={csv} filename={`${ex.title.replace(/\W+/g, '_')}_consegne.csv`} />
      )}
      <ImportModal
        open={showImport}
        onClose={() => setShowImport(false)}
        title="Importa consegne"
        description="Incolla il pacchetto consegne ricevuto da uno studente."
        onImport={(text) => {
          const r = importPackage(text);
          void dlg.alert(r.message, 'Importazione completata');
        }}
      />
    </div>
  );
}
