import { useSyncExternalStore } from 'react';

export type ThemeId = 'dark' | 'light' | 'midnight' | 'hc';

export interface Settings {
  theme: ThemeId;
  fontSize: number;
  fontFamily: string;
  tabSize: number;
  wordWrap: boolean;
  minimap: boolean;
  lineNumbers: boolean;
  autoSave: boolean;
  formatOnSave: boolean;
  bracketColors: boolean;
  stickyScroll: boolean;
  ligatures: boolean;
  renderWhitespace: boolean;
  previewAutoRefresh: boolean;
  clearTerminalOnRun: boolean;
  userName: string;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
  fontSize: 14,
  fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', ui-monospace, monospace",
  tabSize: 4,
  wordWrap: false,
  minimap: true,
  lineNumbers: true,
  autoSave: true,
  formatOnSave: false,
  bracketColors: true,
  stickyScroll: true,
  ligatures: true,
  renderWhitespace: false,
  previewAutoRefresh: true,
  clearTerminalOnRun: true,
  userName: '',
};

const KEY = 'codium:settings';
let current: Settings = read();
const listeners = new Set<() => void>();

function read(): Settings {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function getSettings() {
  return current;
}

export function setSettings(patch: Partial<Settings>) {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    /* storage pieno */
  }
  applyTheme();
  listeners.forEach((l) => l());
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}

export function applyTheme() {
  document.documentElement.dataset.theme = current.theme;
}

export const THEMES: { id: ThemeId; label: string; monaco: string }[] = [
  { id: 'dark', label: 'Codium scuro', monaco: 'codium-dark' },
  { id: 'midnight', label: 'Mezzanotte', monaco: 'codium-midnight' },
  { id: 'light', label: 'Chiaro', monaco: 'codium-light' },
  { id: 'hc', label: 'Contrasto elevato', monaco: 'hc-black' },
];

/** Nome usato nelle sessioni live. */
export function displayName() {
  return current.userName.trim() || 'Ospite';
}
