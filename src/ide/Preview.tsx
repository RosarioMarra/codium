import { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, RotateCw, X, Smartphone, Monitor, Tablet } from 'lucide-react';
import { useIde, useWs } from './context';
import { IconButton } from '../components/ui';
import Markdown from '../components/Markdown';
import { buildPreview, resolvePath } from '../lib/preview';
import { runKindFor } from '../lib/languages';
import { useSettings } from '../lib/settings';

/** Anteprima affiancata: sito web (iframe isolato) o Markdown. */
export default function Preview({ onClose }: { onClose: () => void }) {
  const { ws, term } = useIde();
  const active = useWs((s) => s.active);
  const paths = useWs((s) => s.paths);
  const settings = useSettings();
  const [version, setVersion] = useState(0);
  const [manual, setManual] = useState(0);
  const [device, setDevice] = useState<'full' | 'tablet' | 'phone'>('full');
  const [htmlPath, setHtmlPath] = useState<string | null>(null);

  // quale file mostrare
  const mdPath = active && runKindFor(active) === 'markdown' ? active : null;
  useEffect(() => {
    if (active && runKindFor(active) === 'web') setHtmlPath(active);
    else if (!htmlPath || !paths.includes(htmlPath)) setHtmlPath(paths.find((p) => p === 'index.html') ?? paths.find((p) => p.endsWith('/index.html')) ?? paths.find((p) => /\.html?$/.test(p)) ?? null);
  }, [active, paths, htmlPath]);

  // aggiornamento automatico durante la digitazione
  useEffect(() => {
    let t = 0;
    const h = () => {
      clearTimeout(t);
      t = window.setTimeout(() => setVersion((v) => v + 1), 350);
    };
    ws.session.doc.on('update', h);
    return () => {
      clearTimeout(t);
      ws.session.doc.off('update', h);
    };
  }, [ws]);

  const live = settings.previewAutoRefresh ? version : 0;
  const srcdoc = useMemo(() => (htmlPath ? buildPreview(ws.files(), htmlPath) : ''),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [htmlPath, live, manual, ws]);
  const md = useMemo(() => (mdPath ? ws.content(mdPath) : ''),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mdPath, version]);

  // console del sito → terminale
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const h = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return;
      const d = e.data as { __codium?: string; level?: string; args?: string[]; href?: string };
      if (d?.__codium === 'console') term.write(d.level === 'error' || d.level === 'warn' ? 'err' : 'out', `[anteprima] ${(d.args ?? []).join(' ')}\n`);
      if (d?.__codium === 'navigate' && d.href && htmlPath) {
        const p = resolvePath(htmlPath, d.href);
        if (paths.includes(p)) setHtmlPath(p);
      }
    };
    window.addEventListener('message', h);
    return () => window.removeEventListener('message', h);
  }, [term, htmlPath, paths]);

  const openTab = () => {
    const url = URL.createObjectURL(new Blob([srcdoc], { type: 'text/html' }));
    window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  const width = device === 'phone' ? 375 : device === 'tablet' ? 768 : undefined;

  return (
    <div className="flex h-full flex-col bg-ide-side" data-testid="preview">
      <div className="flex h-9 shrink-0 items-center gap-1 border-b border-ide-border px-2">
        <span className="ml-1 truncate text-xs text-ide-muted">
          {mdPath ? `Anteprima · ${mdPath}` : htmlPath ? (
            <select value={htmlPath} onChange={(e) => setHtmlPath(e.target.value)} className="max-w-48 rounded bg-transparent text-xs text-ide-muted" aria-label="Pagina">
              {paths.filter((p) => /\.html?$/.test(p)).map((p) => <option key={p}>{p}</option>)}
            </select>
          ) : 'Anteprima'}
        </span>
        <div className="ml-auto flex items-center gap-0.5">
          {!mdPath && htmlPath && (
            <>
              <IconButton title="Desktop" active={device === 'full'} onClick={() => setDevice('full')}><Monitor className="size-3.5" /></IconButton>
              <IconButton title="Tablet" active={device === 'tablet'} onClick={() => setDevice('tablet')}><Tablet className="size-3.5" /></IconButton>
              <IconButton title="Telefono" active={device === 'phone'} onClick={() => setDevice('phone')}><Smartphone className="size-3.5" /></IconButton>
              <IconButton title="Ricarica" onClick={() => setManual((m) => m + 1)}><RotateCw className="size-3.5" /></IconButton>
              <IconButton title="Apri in una nuova scheda" onClick={openTab}><ExternalLink className="size-3.5" /></IconButton>
            </>
          )}
          <IconButton title="Chiudi anteprima" onClick={onClose}><X className="size-4" /></IconButton>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {mdPath ? (
          <div className="mx-auto max-w-3xl p-6"><Markdown>{md}</Markdown></div>
        ) : htmlPath ? (
          <div className="flex h-full justify-center bg-ide-bar">
            <iframe
              ref={frame}
              key={manual}
              title="Anteprima del sito"
              srcDoc={srcdoc}
              sandbox="allow-scripts allow-forms allow-modals allow-popups"
              className="h-full bg-white"
              style={{ width: width ?? '100%', boxShadow: width ? '0 0 0 1px var(--ide-border)' : undefined }}
            />
          </div>
        ) : (
          <div className="p-6 text-sm text-ide-dim">Crea un file <code>index.html</code> o apri un file Markdown per vedere l’anteprima.</div>
        )}
      </div>
    </div>
  );
}
