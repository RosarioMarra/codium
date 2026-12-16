import { useEffect, useState } from 'react';

/** Installazione come app (PWA): registra il service worker e intercetta la richiesta di installazione del browser. */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function initPwa() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    notify();
  });
  if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
    });
  }
}

export function usePwaInstall() {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  const installed = isStandalone();
  return {
    installed,
    /** true se il browser può installare con un clic (Chrome, Edge, Android) */
    canPrompt: !!deferred && !installed,
    /** mostrare il pulsante: installazione diretta o istruzioni manuali (iPhone/iPad, Safari, Firefox) */
    available: !installed,
    async install(): Promise<'accepted' | 'dismissed' | 'manual'> {
      if (!deferred) return 'manual';
      const d = deferred;
      await d.prompt();
      const { outcome } = await d.userChoice;
      deferred = null;
      notify();
      return outcome;
    },
  };
}

export function manualInstallHelp() {
  const ua = navigator.userAgent;
  if (isIos()) return 'Su iPhone e iPad apri Codium con Safari, tocca il pulsante Condividi (il quadrato con la freccia verso l’alto) e scegli «Aggiungi alla schermata Home».';
  if (/firefox/i.test(ua)) return 'Firefox per computer non installa le web app: apri Codium con Chrome o Edge e usa il pulsante «Installa app». Su Android, apri il menu ⋮ e scegli «Installa».';
  if (/safari/i.test(ua) && !/chrome|chromium|edg/i.test(ua)) return 'In Safari su Mac apri il menu File (o il pulsante Condividi) e scegli «Aggiungi al Dock».';
  return 'Apri il menu del browser (⋮ in alto a destra) e scegli «Installa Codium» oppure «Trasmetti, salva e condividi → Installa pagina come app». Se la voce non c’è, ricarica la pagina e riprova tra qualche secondo.';
}
