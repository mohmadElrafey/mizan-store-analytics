/** A balance whose pans are two bars of a ledger: what came in, and what is left. */
export function Logo() {
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
      <path d="M14 2v24M9 26h10M4 6h20" fill="none" stroke="currentColor" strokeWidth="2" />
      <rect x="1" y="6" width="6" height="15" fill="currentColor" />
      <rect x="21" y="6" width="6" height="6" fill="var(--kept)" />
    </svg>
  );
}
