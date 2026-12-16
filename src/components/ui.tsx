import { useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { X, Loader2 } from 'lucide-react';

type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
const btnStyles: Record<BtnVariant, string> = {
  primary: 'bg-ide-accent hover:brightness-110 text-ide-accent-fg',
  secondary: 'bg-ide-raised hover:bg-ide-hover text-ide-fg border border-ide-border',
  ghost: 'hover:bg-ide-hover text-ide-muted hover:text-ide-fg',
  danger: 'bg-red-600 hover:bg-red-500 text-white',
};

export function Button({ variant = 'primary', size = 'md', loading, className = '', children, ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: 'sm' | 'md'; loading?: boolean }) {
  const sz = size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-9 px-3.5 text-sm';
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={`inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${sz} ${btnStyles[variant]} ${className}`}
    >
      {loading && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

/** Pulsante icona compatto (barre degli strumenti). */
export function IconButton({ title, active, className = '', children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { title: string; active?: boolean }) {
  return (
    <button
      {...rest}
      title={title}
      aria-label={title}
      className={`inline-flex size-7 items-center justify-center rounded-md transition disabled:opacity-40 ${active ? 'bg-ide-active text-ide-fg' : 'text-ide-muted hover:bg-ide-hover hover:text-ide-fg'} ${className}`}
    >
      {children}
    </button>
  );
}

const fieldCls = 'w-full rounded-md border border-ide-border bg-ide-input px-2.5 py-1.5 text-sm text-ide-fg placeholder:text-ide-dim focus:border-ide-accent focus:outline-none';

/** una larghezza esplicita (w-40…) sostituisce quella predefinita */
const cls = (extra?: string) => `${/(^|\s)w-/.test(extra ?? '') ? fieldCls.replace('w-full ', '') : fieldCls} ${extra ?? ''}`;
export const Input = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cls(p.className)} />;
export const Textarea = (p: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} className={cls(p.className)} />;
export const Select = (p: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={cls(p.className)} />;

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-ide-muted">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-ide-dim">{hint}</span>}
    </label>
  );
}

export function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 py-1">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-4.5 w-8 shrink-0 rounded-full transition ${checked ? 'bg-ide-accent' : 'bg-ide-active'}`}
      >
        <span className={`absolute top-0.5 size-3.5 rounded-full bg-white shadow transition-all ${checked ? 'left-4' : 'left-0.5'}`} />
      </button>
      <span className="min-w-0">
        <span className="block text-sm text-ide-fg">{label}</span>
        {hint && <span className="block text-[11px] text-ide-dim">{hint}</span>}
      </span>
    </label>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]" onMouseDown={onClose}>
      <div
        className={`animate-fade-in max-h-[90vh] w-full overflow-auto rounded-xl border border-ide-border bg-ide-side shadow-2xl ${wide ? 'max-w-3xl' : 'max-w-md'}`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-ide-border px-5 py-3">
          <h2 className="font-semibold">{title}</h2>
          <IconButton title="Chiudi" onClick={onClose}><X className="size-4" /></IconButton>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded border border-ide-border bg-ide-raised px-1.5 py-0.5 font-mono text-[10px] text-ide-muted">{children}</kbd>;
}

export function Avatar({ name, color, size = 24 }: { name: string; color?: string; size?: number }) {
  const initials = name.split(/[\s._-]+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('');
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return (
    <span
      title={name}
      className="inline-flex shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white ring-2 ring-ide-bar"
      style={{ width: size, height: size, background: color ?? `hsl(${h} 60% 45%)` }}
    >
      {initials || '?'}
    </span>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex h-full items-center justify-center gap-2 p-10 text-ide-muted">
      <Loader2 className="size-5 animate-spin" /> {label ?? 'Caricamento…'}
    </div>
  );
}

export function timeAgo(s: string) {
  const d = (Date.now() - new Date(s).getTime()) / 1000;
  if (d < 60) return 'adesso';
  if (d < 3600) return `${Math.floor(d / 60)} min fa`;
  if (d < 86400) return `${Math.floor(d / 3600)} h fa`;
  if (d < 86400 * 7) return `${Math.floor(d / 86400)} g fa`;
  return new Date(s).toLocaleDateString('it-IT', { day: '2-digit', month: 'short', year: 'numeric' });
}
