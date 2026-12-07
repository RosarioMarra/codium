import { useSyncExternalStore } from 'react';

export interface Toast { id: number; text: string; kind: 'info' | 'ok' | 'err' }
let toasts: Toast[] = [];
let n = 0;
const ls = new Set<() => void>();
const emit = () => ls.forEach((l) => l());

export function toast(text: string, kind: Toast['kind'] = 'info', ms = 3200) {
  const id = ++n;
  toasts = [...toasts.slice(-3), { id, text, kind }];
  emit();
  setTimeout(() => {
    toasts = toasts.filter((t) => t.id !== id);
    emit();
  }, ms);
}

export const useToasts = () => useSyncExternalStore((l) => (ls.add(l), () => ls.delete(l)), () => toasts);
