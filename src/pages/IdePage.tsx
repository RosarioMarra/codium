import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Workspace } from '../ide/workspace';
import Ide from '../ide/Ide';
import { createProject, getMeta, loadProject, useProjects } from '../lib/projects';
import { setSettings, getSettings } from '../lib/settings';
import { Button, Input } from '../components/ui';
import { decodeShare } from '../lib/share';
import { Spinner } from '../components/ui';
import { toast } from '../lib/toast';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { authError, useAuth } from '../lib/auth';
import { createLesson, getLesson, joinWithCode, type ClassRoom } from '../lib/school';
import { RequireAuth } from './Dashboard';

export default function IdePage() {
  const { id = '' } = useParams();
  const [ws, setWs] = useState<Workspace | null>(null);
  const [missing, setMissing] = useState(false);
  const navState = useLocation().state as { live?: boolean; startLesson?: { classId: string; mode: 'view' | 'edit' } } | null;
  const autoLive = Boolean(navState?.live);
  const startLesson = navState?.startLesson;

  useEffect(() => {
    let cancelled = false;
    let w: Workspace | null = null;
    setMissing(false);
    void (async () => {
      const meta = getMeta(id);
      const data = meta ? await loadProject(id) : undefined;
      if (cancelled) return;
      if (!meta || !data) return setMissing(true);
      w = new Workspace(meta, data);
      if (startLesson) {
        try {
          const snap = await getDoc(doc(db, 'classes', startLesson.classId));
          const c = { id: snap.id, ...snap.data() } as ClassRoom;
          w.setMode(startLesson.mode);
          const sid = await createLesson(c, { title: meta.name, language: meta.language, mode: startLesson.mode });
          if (cancelled) return;
          w.startLive({ classId: c.id, sessionId: sid, className: c.name });
          toast(`Lezione avviata: gli studenti di ${c.name} la vedono nella loro area personale`, 'ok', 5000);
          history.replaceState({ ...history.state, usr: null }, '');
        } catch (e) {
          toast(`Impossibile avviare la lezione: ${authError(e)}`, 'err');
        }
      } else if (autoLive) w.startLive();
      setWs(w);
    })();
    return () => {
      cancelled = true;
      w?.destroy();
      setWs(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (missing) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 text-ide-muted">
        <p>Progetto non trovato in questo browser.</p>
        <Link to="/progetti" className="text-ide-accent hover:underline">Torna ai progetti</Link>
      </div>
    );
  }
  if (!ws) return <Spinner label="Apertura del progetto…" />;
  return <Ide key={ws.id} ws={ws} />;
}

/** #/s/<codice>: importa un progetto condiviso tramite link. */
export function ShareImport() {
  const { code = '' } = useParams();
  const navigate = useNavigate();
  useEffect(() => {
    let done = false;
    void (async () => {
      try {
        const p = await decodeShare(code);
        if (done) return;
        done = true;
        const pid = await createProject({ name: p.name, language: p.language, files: p.files, entry: p.entry });
        toast('Progetto condiviso aperto: questa è la tua copia', 'ok');
        navigate(`/p/${pid}`, { replace: true });
      } catch {
        toast('Link di condivisione non valido', 'err');
        navigate('/', { replace: true });
      }
    })();
    return () => { done = true; };
  }, [code, navigate]);
  return <Spinner label="Apertura del progetto condiviso…" />;
}

/** #/live/<codice>: entra in una lezione o sessione live. */
export function LiveJoin() {
  const { room = '' } = useParams();
  const navigate = useNavigate();
  const projects = useProjects();
  const [name, setName] = useState(getSettings().userName);
  const own = projects.find((p) => p.liveRoom === room || p.id === room);

  const join = async () => {
    // il docente (stesso browser) riapre il suo progetto, gli altri una copia sincronizzata
    if (own) return navigate(`/p/${own.id}`, { replace: true, state: { live: true } });
    const id = `live-${room}`;
    if (!getMeta(id)) await createProject({ id, name: `Lezione ${room}`, language: 'python', files: [], entry: null, live: true });
    navigate(`/p/${id}`, { replace: true });
  };

  useEffect(() => {
    if (own || getSettings().userName.trim()) void join();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (own || getSettings().userName.trim()) return <Spinner label="Collegamento alla sessione…" />;
  return (
    <div className="flex h-full items-center justify-center bg-ide-bg p-6">
      <form
        className="w-full max-w-sm space-y-4 rounded-2xl border border-ide-border bg-ide-side p-6 shadow-xl"
        onSubmit={(e) => { e.preventDefault(); if (name.trim()) { setSettings({ userName: name.trim() }); void join(); } }}
      >
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-ide-muted">Lezione</div>
          <div className="font-mono text-3xl font-bold tracking-[0.2em]">{room}</div>
        </div>
        <label className="block space-y-1">
          <span className="text-sm text-ide-muted">Come ti chiami?</span>
          <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome e cognome" aria-label="Il tuo nome" />
        </label>
        <Button type="submit" className="w-full" disabled={!name.trim()}>Entra</Button>
      </form>
    </div>
  );
}

/** #/lezione/<classe>/<sessione>: lo studente entra nella lezione della sua classe. */
export function LessonJoin() {
  return <RequireAuth><LessonJoinInner /></RequireAuth>;
}

function LessonJoinInner() {
  const { classId = '', sessionId = '' } = useParams();
  const navigate = useNavigate();
  const projects = useProjects();
  const { profile } = useAuth();
  const [error, setError] = useState('');

  useEffect(() => {
    let stop = false;
    void (async () => {
      // il docente riapre il progetto da cui ha avviato la lezione
      const own = projects.find((p) => p.lesson?.sessionId === sessionId && !p.live);
      if (own) return navigate(`/p/${own.id}`, { replace: true, state: { live: true } });
      try {
        const s = await getLesson(classId, sessionId);
        if (stop) return;
        if (!s) return setError('Lezione non trovata.');
        if (s.teacherId === profile?.uid) return setError('Hai avviato questa lezione da un altro browser o dispositivo: riprendila da lì oppure terminala dalla pagina della classe.');
        const c = await getDoc(doc(db, 'classes', classId));
        const className = (c.data() as ClassRoom | undefined)?.name ?? 'Classe';
        const id = `cl-${sessionId}`;
        if (!getMeta(id)) {
          await createProject({ id, name: `${s.title}`, language: s.language, files: [], entry: null, live: true, lesson: { classId, sessionId, className } });
        }
        if (!s.active) toast('La lezione è terminata: trovi qui il codice', 'info');
        navigate(`/p/${id}`, { replace: true });
      } catch (e) {
        if (!stop) setError(authError(e) === 'Operazione non consentita.' ? 'Non sei iscritto a questa classe.' : authError(e));
      }
    })();
    return () => { stop = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId, sessionId]);

  if (error) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="max-w-md text-ide-muted">{error}</p>
        <Link to="/dashboard" className="text-ide-accent hover:underline">Torna all’area personale</Link>
      </div>
    );
  }
  return <Spinner label="Collegamento alla lezione…" />;
}

/** #/entra/<codice>: iscrizione rapida a una classe (link o QR del docente). */
export function JoinClass() {
  return <RequireAuth><JoinClassInner /></RequireAuth>;
}

function JoinClassInner() {
  const { code = '' } = useParams();
  const navigate = useNavigate();
  const { profile } = useAuth();
  useEffect(() => {
    let stop = false;
    void joinWithCode(code, profile!).then(
      (r) => { if (!stop) { toast(`Sei entrato in ${r.name}`, 'ok'); navigate(`/classe/${r.classId}`, { replace: true }); } },
      (e) => { if (!stop) { toast(authError(e), 'err'); navigate('/dashboard', { replace: true }); } },
    );
    return () => { stop = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);
  return <Spinner label="Iscrizione alla classe…" />;
}
