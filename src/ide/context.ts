import { createContext, useContext, useSyncExternalStore } from 'react';
import type { Workspace, WsState } from './workspace';
import type { TerminalBuffer } from './terminal';

export type SideView = 'explorer' | 'search' | 'run' | 'live' | 'settings';
export type PanelTab = 'terminal' | 'console' | 'problems';

export interface Command {
  id: string;
  label: string;
  category?: string;
  keys?: string;
  run: () => void;
}

export interface Problem {
  path: string;
  severity: 'error' | 'warning' | 'info';
  message: string;
  line: number;
  column: number;
  source?: string;
}

export interface IdeApi {
  ws: Workspace;
  term: TerminalBuffer;
  running: boolean;
  waitingInput: string | null;
  runTarget: string | null;
  run: (path?: string) => void;
  stop: () => void;
  sendInput: (s: string | null) => void;
  stdin: string;
  setStdin: (s: string) => void;
  interactive: boolean;
  setInteractive: (v: boolean) => void;
  commands: Command[];
  exec: (id: string) => void;
  problems: Problem[];
  showPanel: (tab?: PanelTab) => void;
  setSideView: (v: SideView) => void;
  openPalette: (mode: 'files' | 'commands' | 'line') => void;
  previewOpen: boolean;
  togglePreview: (open?: boolean) => void;
  format: (path?: string) => Promise<void>;
  cursor: { line: number; column: number; selected: number };
  setCursor: (c: { line: number; column: number; selected: number }) => void;
}

export const IdeCtx = createContext<IdeApi | null>(null);

export function useIde() {
  const c = useContext(IdeCtx);
  if (!c) throw new Error('useIde fuori dal contesto');
  return c;
}

export function useWs<T>(sel: (s: WsState) => T): T {
  const { ws } = useIde();
  return useSyncExternalStore(ws.subscribe, () => sel(ws.getState()));
}
