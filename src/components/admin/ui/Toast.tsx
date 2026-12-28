// Fixed notice for the outcome of an action. Errors use role=alert; success uses a polite status.
export default function Toast({ message, tone, onDismiss }: { message: string | null; tone: "ok" | "error"; onDismiss: () => void }) {
  if (!message) return null;
  const isError = tone === "error";
  return (
    <div role={isError ? "alert" : "status"} aria-live={isError ? "assertive" : "polite"}
      className="fixed inset-x-4 bottom-20 z-50 mx-auto flex max-w-md items-start gap-3 rounded-xl bg-[#131a26] p-4 text-sm shadow-lg ring-1 ring-white/10 md:inset-x-auto md:bottom-6 md:right-6">
      <span aria-hidden="true" className={`mt-1 size-2 shrink-0 rounded-full ${isError ? "bg-rose-400" : "bg-emerald-400"}`} />
      <p className={`flex-1 ${isError ? "text-rose-200" : "text-emerald-200"}`}>{message}</p>
      <button type="button" onClick={onDismiss} aria-label="Dismiss message"
        className="-m-2 flex size-10 shrink-0 items-center justify-center rounded-lg text-slate-300 hover:text-slate-100 [outline-offset:2px] focus-visible:[outline:2px_solid_var(--focus)]">
        <span aria-hidden="true">×</span>
      </button>
    </div>
  );
}
