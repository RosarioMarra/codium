import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { Button, Input, Modal } from './ui';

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
            <p className="whitespace-pre-wrap text-sm text-ide-muted">{d.message}</p>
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
