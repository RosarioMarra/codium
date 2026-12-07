import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Workspace } from '../ide/workspace';
import Ide from '../ide/Ide';
import { createProject, getMeta, loadProject } from '../lib/projects';
import { decodeShare } from '../lib/share';
import { Spinner } from '../components/ui';
import { toast } from '../lib/toast';

export default function IdePage() {
  const { id = '' } = useParams();
  const [ws, setWs] = useState<Workspace | null>(null);
  const [missing, setMissing] = useState(false);
  const autoLive = Boolean((useLocation().state as { live?: boolean } | null)?.live);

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
      if (autoLive) w.startLive();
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
        <Link to="/" className="text-ide-accent hover:underline">Torna ai progetti</Link>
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

/** #/live/<stanza>: entra in una sessione live. */
export function LiveJoin() {
  const { room = '' } = useParams();
  const navigate = useNavigate();
  useEffect(() => {
    void (async () => {
      // il proprietario apre il suo progetto, gli altri una copia sincronizzata
      // (anche in un'altra scheda dello stesso browser: si unisce alla sessione)
      if (getMeta(room)) return navigate(`/p/${room}`, { replace: true, state: { live: true } });
      const id = `live-${room}`;
      if (!getMeta(id)) await createProject({ id, name: 'Sessione live', language: 'python', files: [], entry: null, live: true });
      navigate(`/p/${id}`, { replace: true });
    })();
  }, [room, navigate]);
  return <Spinner label="Collegamento alla sessione…" />;
}
