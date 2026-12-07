// Messaggi scambiati tra l'IDE e i worker di esecuzione.
export interface RunFile { path: string; content: string }

export type WorkerOut =
  | { t: 'out'; s: string }
  | { t: 'err'; s: string }
  | { t: 'sys'; s: string }
  | { t: 'table'; columns: string[]; rows: unknown[][] }
  | { t: 'input'; prompt: string }
  | { t: 'ready' }
  | { t: 'done'; code: number; ms: number }
  | { t: 'repl'; id: number; ok: boolean; s: string };

export type WorkerIn =
  | { t: 'run'; files: RunFile[]; entry: string; stdin: string; baseUrl?: string; wasmUrl?: string; interactive: boolean }
  | { t: 'input'; s: string | null }
  | { t: 'repl'; id: number; code: string; baseUrl?: string };
