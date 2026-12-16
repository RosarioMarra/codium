import { Navigate, Route, Routes } from 'react-router-dom';
import { CheckCircle2, AlertCircle, Info } from 'lucide-react';
import { lazy, Suspense } from 'react';
import { Spinner } from './components/ui';

// dopo un aggiornamento del sito i vecchi file non esistono più: si ricarica una volta la pagina
function retry<T>(load: () => Promise<T>): () => Promise<T> {
  return () => load().catch((e) => {
    if (!sessionStorage.getItem('codium:chunk-reload')) {
      sessionStorage.setItem('codium:chunk-reload', '1');
      location.reload();
      return new Promise<T>(() => {});
    }
    throw e;
  }).then((m) => {
    sessionStorage.removeItem('codium:chunk-reload');
    return m;
  });
}
const Home = lazy(retry(() => import('./pages/Home')));
const ideModule = retry(() => import('./pages/IdePage'));
const IdePage = lazy(ideModule);
const JoinClass = lazy(() => ideModule().then((m) => ({ default: m.JoinClass })));
const LessonJoin = lazy(() => ideModule().then((m) => ({ default: m.LessonJoin })));
const LiveJoin = lazy(() => ideModule().then((m) => ({ default: m.LiveJoin })));
const ShareImport = lazy(() => ideModule().then((m) => ({ default: m.ShareImport })));
import Landing from './pages/Landing';
import Login, { Welcome } from './pages/Login';
import Dashboard, { RequireAuth } from './pages/Dashboard';
import ClassPage from './pages/ClassPage';
import Admin from './pages/Admin';
import { useToasts } from './lib/toast';

export default function App() {
  return (
    <>
      <Suspense fallback={<Spinner />}>
      <Routes>
        <Route index element={<Landing />} />
        <Route path="accedi" element={<Login />} />
        <Route path="benvenuto" element={<Welcome />} />
        <Route path="dashboard" element={<RequireAuth><Dashboard /></RequireAuth>} />
        <Route path="classe/:id" element={<RequireAuth><ClassPage /></RequireAuth>} />
        <Route path="admin" element={<RequireAuth><Admin /></RequireAuth>} />
        <Route path="lezione/:classId/:sessionId" element={<LessonJoin />} />
        <Route path="entra/:code" element={<JoinClass />} />
        <Route path="progetti" element={<Home />} />
        <Route path="p/:id" element={<IdePage />} />
        <Route path="s/:code" element={<ShareImport />} />
        <Route path="live/:room" element={<LiveJoin />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
      <Toaster />
    </>
  );
}

function Toaster() {
  const toasts = useToasts();
  return (
    <div className="pointer-events-none fixed right-4 bottom-10 z-[80] flex flex-col items-end gap-2" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="animate-fade-in pointer-events-auto flex max-w-sm items-start gap-2 rounded-lg border border-ide-border bg-ide-raised px-3 py-2 text-sm text-ide-fg shadow-xl">
          {t.kind === 'ok' ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-ide-ok" /> : t.kind === 'err' ? <AlertCircle className="mt-0.5 size-4 shrink-0 text-ide-err" /> : <Info className="mt-0.5 size-4 shrink-0 text-ide-accent" />}
          <span>{t.text}</span>
        </div>
      ))}
    </div>
  );
}
