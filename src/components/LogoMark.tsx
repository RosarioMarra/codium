import { useId } from 'react';

/** Marchio di Codium: una "C" seguita dal cursore di scrittura. */
export function LogoMark({ size = 32, className = '' }: { size?: number; className?: string }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4f46e5" />
          <stop offset="1" stopColor="#7c3aed" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill={`url(#${id})`} />
      <path d="M18.8 9.86A7.5 7.5 0 1 0 18.8 22.14" fill="none" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" />
      <rect x="22.2" y="9.8" width="3" height="12.4" rx="1.5" fill="#67e8f9" />
    </svg>
  );
}
