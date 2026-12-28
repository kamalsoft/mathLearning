// Polite status text plus pulsing placeholder rows. Pulse stops under prefers-reduced-motion.
export default function LoadingState({ label }: { label: string }) {
  return (
    <div role="status" aria-live="polite" className="space-y-3">
      <p className="text-sm text-slate-400">{label}</p>
      <div aria-hidden="true" className="space-y-2">
        {[0, 1, 2].map((i) => <div key={i} className="h-12 rounded-lg bg-white/5 motion-safe:animate-pulse" />)}
      </div>
    </div>
  );
}
