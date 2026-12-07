import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Copy, Download, Upload, Check } from 'lucide-react';
import { Button, ErrorBox, Input, Modal, Textarea } from './ui';

/**
 * Dialoghi interni all'app (sostituiscono alert/confirm/prompt, che alcuni
 * ambienti di hosting bloccano).
 */
type DialogState =
  | { type: 'confirm'; title: string; message: string; danger?: boolean; resolve: (v: boolean) => void }
  | { type: 'prompt'; title: string; message: string; value: string; resolve: (v: string | null) => void }
  | { type: 'alert'; title: string; message: string; resolve: () => void };

interface Ctx {
  confirm: (message: string, opts?: { title?: string; danger?: boolean }) => Promise<boolean>;
  prompt: (message: string, initial?: string, title?: string) => Promise<string | null>;
  alert: (message: string, title?: string) => Promise<void>;
}

const DialogCtx = createContext<Ctx | null>(null);

export function DialogProvider({ children }: { children: ReactNode }) {
  const [d, setD] = useState<DialogState | null>(null);
  const [val, setVal] = useState('');

  const confirm = useCallback<Ctx['confirm']>(
    (message, opts) => new Promise((resolve) => setD({ type: 'confirm', title: opts?.title ?? 'Conferma', message, danger: opts?.danger, resolve })),
    [],
  );
  const prompt = useCallback<Ctx['prompt']>((message, initial = '', title = 'Inserisci') => {
    setVal(initial);
    return new Promise((resolve) => setD({ type: 'prompt', title, message, value: initial, resolve }));
  }, []);
  const alert = useCallback<Ctx['alert']>((message, title = 'Attenzione') => new Promise((resolve) => setD({ type: 'alert', title, message, resolve })), []);

  const close = (result?: unknown) => {
    if (!d) return;
    if (d.type === 'confirm') d.resolve(Boolean(result));
    else if (d.type === 'prompt') d.resolve((result as string | null) ?? null);
    else d.resolve();
    setD(null);
  };

  return (
    <DialogCtx.Provider value={{ confirm, prompt, alert }}>
      {children}
      <Modal open={!!d} onClose={() => close(d?.type === 'prompt' ? null : false)} title={d?.title ?? ''}>
        {d && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              close(d.type === 'prompt' ? val : true);
            }}
            className="space-y-4"
          >
            <p className="whitespace-pre-wrap text-sm text-zinc-300">{d.message}</p>
            {d.type === 'prompt' && <Input autoFocus value={val} onChange={(e) => setVal(e.target.value)} />}
            <div className="flex justify-end gap-2">
              {d.type !== 'alert' && (
                <Button type="button" variant="secondary" onClick={() => close(d.type === 'prompt' ? null : false)}>Annulla</Button>
              )}
              <Button type="submit" autoFocus={d.type !== 'prompt'} variant={d.type === 'confirm' && d.danger ? 'danger' : 'primary'}>
                {d.type === 'alert' ? 'Ok' : 'Conferma'}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </DialogCtx.Provider>
  );
}

export function useDialog() {
  const c = useContext(DialogCtx);
  if (!c) throw new Error('useDialog fuori da DialogProvider');
  return c;
}

/** Mostra un testo da condividere, con Copia e Scarica. */
export function ExportModal({ open, onClose, title, description, text, filename }: {
  open: boolean; onClose: () => void; title: string; description: string; text: string; filename: string;
}) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* copia manuale dalla casella */
    }
  };
  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = filename;
    a.click();
  };
  return (
    <Modal open={open} onClose={onClose} title={title} wide>
      <div className="space-y-3">
        <p className="text-sm text-zinc-400">{description}</p>
        <Textarea readOnly rows={10} value={text} className="font-mono text-xs" onFocus={(e) => e.target.select()} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={download}><Download className="size-4" /> Salva file</Button>
          <Button onClick={copy}>{copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? 'Copiato!' : 'Copia'}</Button>
        </div>
      </div>
    </Modal>
  );
}

/** Incolla un pacchetto o carica un file .json. */
export function ImportModal({ open, onClose, title, description, onImport }: {
  open: boolean; onClose: () => void; title: string; description: string; onImport: (text: string) => void;
}) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const run = (t: string) => {
    setError(null);
    try {
      onImport(t);
      setText('');
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title={title} wide>
      <div className="space-y-3">
        <p className="text-sm text-zinc-400">{description}</p>
        <ErrorBox error={error} />
        <Textarea rows={8} className="font-mono text-xs" placeholder="Incolla qui il pacchetto…" value={text} onChange={(e) => setText(e.target.value)} />
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json,text/plain"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) run(await f.text());
            e.target.value = '';
          }}
        />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => fileRef.current?.click()}><Upload className="size-4" /> Carica file</Button>
          <Button onClick={() => run(text)} disabled={!text.trim()}>Importa</Button>
        </div>
      </div>
    </Modal>
  );
}
