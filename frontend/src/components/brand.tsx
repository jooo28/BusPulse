/** A bus, divided by the pulse of its own signal. The same drawing is in public/favicon.svg and index.html. */
const ROOF = 'M3 7a2.5 2.5 0 0 1 2.5-2.5H26.4L29 12.85L18.93 12.85 17.11 16.08 12.62 6.3 8.84 12.85 3 12.85Z';
const BODY = 'M3 15.15 10.16 15.15 12.38 11.3 16.89 21.12 20.27 15.15 29 15.15V23H26.6A4.2 4.2 0 0 0 18.4 23H13.6A4.2 4.2 0 0 0 5.4 23H3Z';

export function Mark({ className = '', isLoading = false }: { className?: string; isLoading?: boolean }) {
  return (
    <svg viewBox="2 2 28 28" className={`${className} ${isLoading ? 'mark-loading' : ''}`} fill="currentColor" aria-hidden>
      <path d={ROOF} />
      <path d={BODY} />
      <circle cx="9.5" cy="24" r="2.9" />
      <circle cx="22.5" cy="24" r="2.9" />
    </svg>
  );
}

export function Wordmark({ className = '' }: { className?: string }) {
  return <span lang="en" className={`display ${className}`}>BUSPULSE</span>;
}
