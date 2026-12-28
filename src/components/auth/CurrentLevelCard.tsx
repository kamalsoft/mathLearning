// Signed-in Learn page: one line for the current section, and a link to the stage map on the Report tab.
export function CurrentLevelCard({ summary }: { summary: string }) {
  return (
    <section aria-label="Your learning level" className="levels-v2 landing-edge min-w-0 rounded-2xl">
      <div className="landing-panel landing-inner flex min-w-0 flex-wrap items-center justify-between gap-3 p-5 sm:p-6">
        <p className="text-sm font-medium text-slate-100">{summary}</p>
        <button
          type="button"
          className="btn min-h-10"
          onClick={() => window.dispatchEvent(new CustomEvent("studio:navigate", { detail: "report" }))}
        >
          See your stage map
        </button>
      </div>
    </section>
  );
}
