import { useId } from 'react';

/**
 * Marchio di Codium dentro l'app: la "C" seguita dal cursore, senza sfondo.
 * La C prende il colore del testo (grigio scuro sulle pagine chiare, bianco su quelle scure);
 * il cursore resta indaco. Le icone dell'app installata (public/icons, favicon) hanno invece il fondo titanio.
 */
export function LogoMark({ size = 32, className = '' }: { size?: number; className?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg width={size} height={size} viewBox="5.6 5.6 21 21" className={`shrink-0 ${className}`} aria-hidden>
      <defs>
        <linearGradient id={`${id}cur`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#a5b4fc" />
          <stop offset="1" stopColor="#6366f1" />
        </linearGradient>
        <filter id={`${id}gl`} x="-1" y="-1" width="3" height="3">
          <feGaussianBlur stdDeviation=".8" />
        </filter>
      </defs>
      <path d="M18.8 9.86A7.5 7.5 0 1 0 18.8 22.14" fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" />
      <rect x="22.2" y="9.8" width="3" height="12.4" rx="1.5" fill="#818cf8" filter={`url(#${id}gl)`} opacity=".55" />
      <rect x="22.2" y="9.8" width="3" height="12.4" rx="1.5" fill={`url(#${id}cur)`} />
    </svg>
  );
}
