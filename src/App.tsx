import { Navigate, Route, Routes } from 'react-router-dom';
import { CheckCircle2, AlertCircle, Info } from 'lucide-react';
import Home from './pages/Home';
import IdePage, { LiveJoin, ShareImport } from './pages/IdePage';
import { useToasts } from './lib/toast';

export default function App() {
  return (
    <>
      <Routes>
        <Route index element={<Home />} />
        <Route path="p/:id" element={<IdePage />} />
        <Route path="s/:code" element={<ShareImport />} />
        <Route path="live/:room" element={<LiveJoin />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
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
