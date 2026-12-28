// Brand mark: three digit tiles read right to left, with a carry arrow curling back from the ones tile.
// The mark keeps fixed colours (dark tile, sky accent) so it reads on both themes; the wordmark uses
// currentColor so it follows the surrounding text colour.
export default function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <svg viewBox="0 0 64 64" width="28" height="28" role="img" aria-label="Mental Math Atelier" className="shrink-0">
        <rect x="2" y="2" width="60" height="60" rx="14" fill="#131A26" />
        <rect x="6" y="38" width="14" height="16" rx="4" fill="none" stroke="#38bdf8" strokeOpacity="0.5" strokeWidth="2.5" />
        <rect x="25" y="38" width="14" height="16" rx="4" fill="#38bdf8" fillOpacity="0.5" />
        <rect x="44" y="38" width="14" height="16" rx="4" fill="#38bdf8" />
        <path d="M51 34 C51 6, 13 6, 13 32" fill="none" stroke="#38bdf8" strokeWidth="4.5" strokeLinecap="round" />
        <path d="M7.5 26.5 L13 33 L18.5 26.5" fill="none" stroke="#38bdf8" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span aria-hidden="true" className="text-sm font-semibold tracking-tight">Mental Math Atelier</span>
    </span>
  );
}
