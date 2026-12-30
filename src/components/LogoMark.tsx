import { useId } from 'react';

/** Marchio di Codium: una "C" seguita dal cursore di scrittura, su fondo titanio. */
export function LogoMark({ size = 32, className = '' }: { size?: number; className?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden>
      <defs>
        <linearGradient id={`${id}bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5b5b60" />
          <stop offset=".45" stopColor="#2f3034" />
          <stop offset="1" stopColor="#141416" />
        </linearGradient>
        <radialGradient id={`${id}sh`} cx=".3" cy=".15" r=".8">
          <stop offset="0" stopColor="#fff" stopOpacity=".22" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}rim`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".45" />
          <stop offset=".5" stopColor="#fff" stopOpacity=".05" />
          <stop offset="1" stopColor="#fff" stopOpacity=".2" />
        </linearGradient>
        <linearGradient id={`${id}c`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" />
          <stop offset="1" stopColor="#c7c7cc" />
        </linearGradient>
        <linearGradient id={`${id}cur`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#a5b4fc" />
          <stop offset="1" stopColor="#6366f1" />
        </linearGradient>
        <filter id={`${id}gl`} x="-1" y="-1" width="3" height="3">
          <feGaussianBlur stdDeviation=".9" />
        </filter>
      </defs>
      <rect width="32" height="32" rx="7.2" fill={`url(#${id}bg)`} />
      <rect width="32" height="32" rx="7.2" fill={`url(#${id}sh)`} />
      <rect x=".4" y=".4" width="31.2" height="31.2" rx="6.9" fill="none" stroke={`url(#${id}rim)`} strokeWidth=".8" />
      <path d="M18.8 9.86A7.5 7.5 0 1 0 18.8 22.14" fill="none" stroke={`url(#${id}c)`} strokeWidth="3.6" strokeLinecap="round" />
      <rect x="22.2" y="9.8" width="3" height="12.4" rx="1.5" fill="#818cf8" filter={`url(#${id}gl)`} opacity=".8" />
      <rect x="22.2" y="9.8" width="3" height="12.4" rx="1.5" fill={`url(#${id}cur)`} />
    </svg>
  );
}
