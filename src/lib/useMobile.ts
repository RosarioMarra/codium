import { useSyncExternalStore } from 'react';

/** true su schermi stretti (smartphone o tablet in verticale): l'IDE usa il layout a schede. */
const QUERY = '(max-width: 767px)';
const mq = typeof window !== 'undefined' ? window.matchMedia(QUERY) : null;

export function isMobileNow() {
  return !!mq?.matches;
}

export function useMobile() {
  return useSyncExternalStore(
    (cb) => {
      mq?.addEventListener('change', cb);
      return () => mq?.removeEventListener('change', cb);
    },
    isMobileNow,
    () => false,
  );
}
