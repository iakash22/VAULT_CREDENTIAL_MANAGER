/** A droplet with a keyhole: sealed, but liquid. */
export function Brand() {
  return (
    <span className="flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden="true">
        <defs>
          <linearGradient id="brand-fill" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="rgb(var(--iri-1))" />
            <stop offset="0.4" stopColor="rgb(var(--accent-200))" />
            <stop offset="1" stopColor="rgb(var(--accent-500))" />
          </linearGradient>
        </defs>
        <path d="M16 2.5c5 5.2 11 10.4 11 16.7A10.8 10.8 0 0 1 16 30 10.8 10.8 0 0 1 5 19.2C5 12.9 11 7.7 16 2.5z" fill="url(#brand-fill)" />
        <path d="M16 14.5a3 3 0 0 0-1.5 5.6L13.7 24h4.6l-.8-3.9a3 3 0 0 0-1.5-5.6z" fill="rgb(var(--void))" />
      </svg>
      <span className="text-xl font-semibold tracking-[-0.03em]">Vault</span>
    </span>
  );
}
