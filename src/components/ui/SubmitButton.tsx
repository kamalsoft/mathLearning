// Form submit button that keeps its width while busy: a spinner and the busy text replace the label, so the form does not jump.
export default function SubmitButton({ busy, label, busyLabel, disabled, className = "" }: {
  busy: boolean; label: string; busyLabel: string; disabled?: boolean; className?: string;
}) {
  return (
    <button type="submit" className={`btn btn-primary submit-morph ${className}`.trim()} disabled={busy || disabled} aria-busy={busy || undefined}>
      <span className="submit-spinner" aria-hidden="true" data-busy={busy || undefined} />
      <span>{busy ? busyLabel : label}</span>
    </button>
  );
}
