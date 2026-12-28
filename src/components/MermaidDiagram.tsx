"use client";

import { useEffect, useId, useState } from "react";

// Client-side Mermaid renderer with an error fallback that shows the source.
export default function MermaidDiagram({ chart, caption }: { chart: string; caption?: string }) {
  const id = "mmd" + useId().replace(/:/g, "");
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const mermaid = (await import("mermaid")).default;
        mermaid.initialize({ startOnLoad: false, theme: document.documentElement.dataset.theme === "light" ? "default" : "dark", securityLevel: "strict" });
        const { svg: out } = await mermaid.render(id, chart);
        if (!cancelled) setSvg(out);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [chart, id]);

  return (
    <figure className="rounded-xl border border-white/10 bg-[#131a26] p-4">
      {error ? (
        <div role="alert" className="space-y-2">
          <p className="text-sm text-amber-300">Diagram could not render: {error}</p>
          <pre className="overflow-x-auto text-xs text-slate-400">{chart}</pre>
        </div>
      ) : svg ? (
        <div className="overflow-x-auto [&_svg]:mx-auto [&_svg]:max-w-full" dangerouslySetInnerHTML={{ __html: svg }} />
      ) : (
        <p className="text-sm text-slate-400">Rendering diagram…</p>
      )}
      {caption && <figcaption className="mt-2 text-xs text-slate-400">{caption}</figcaption>}
    </figure>
  );
}
