// Configurazione rilevata all'avvio: se l'app è servita da "npm run aula"
// (PC del docente), il relay per le sessioni live è sullo stesso server.
export interface AulaConfig { aula: boolean; urls: string[]; port?: number }

let config: AulaConfig = { aula: false, urls: [] };

export async function loadAulaConfig() {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 1500);
    const r = await fetch(new URL('aula.json', document.baseURI), { signal: ctrl.signal, cache: 'no-store' });
    clearTimeout(t);
    if (r.ok && (r.headers.get('content-type') ?? '').includes('json')) config = { ...config, ...(await r.json()) };
  } catch {
    /* sito statico: nessun relay locale */
  }
  return config;
}

export const getAula = () => config;

const ENV_RELAY = (import.meta.env.VITE_COLLAB_WS_URL as string | undefined) ?? '';

/** Indirizzo del relay WebSocket (vuoto = solo schede dello stesso browser). */
export function relayUrl(): string {
  if (config.aula) return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
  return ENV_RELAY;
}

const isLocalHost = () => ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

/** Indirizzo da dare agli studenti (non "localhost" se il docente apre l'app dal proprio PC). */
export function publicBase(): string {
  if (config.aula && isLocalHost() && config.urls[0]) return config.urls[0].replace(/\/$/, '') + location.pathname;
  return location.origin + location.pathname;
}

export function liveLink(room: string) {
  return `${publicBase()}#/live/${room}`;
}
