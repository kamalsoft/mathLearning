"use client";

import { useState } from "react";
import { useStudio } from "../StudioProvider";
import { SKILL_LABEL, SKILL_ORDER, type SkillId } from "@/lib/skills";
import { buildWorksheet, MAX_COUNT, MIN_COUNT, type Worksheet as WorksheetData } from "@/lib/worksheet";
import { downloadWorksheetPdf } from "@/lib/worksheetPdf";

export default function Worksheet() {
  const { state, kernel } = useStudio();
  const unlocked = SKILL_ORDER.filter((s) => state?.unlocked.includes(s));
  const [picked, setPicked] = useState<SkillId[] | null>(null);
  const [count, setCount] = useState("20");
  const [seedText, setSeedText] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [ws, setWs] = useState<WorksheetData | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Until the learner picks, every unlocked skill is selected.
  const selected = picked ?? unlocked;

  const toggle = (s: SkillId) => {
    const next = selected.includes(s) ? selected.filter((x) => x !== s) : [...selected, s];
    setPicked(SKILL_ORDER.filter((x) => next.includes(x)));
  };

  const generate = () => {
    const n = Number(count);
    if (!Number.isInteger(n) || n < MIN_COUNT || n > MAX_COUNT) {
      setError(`Count must be a whole number from ${MIN_COUNT} to ${MAX_COUNT}.`);
      return;
    }
    if (selected.length === 0) { setError("Pick at least one unlocked skill."); return; }
    const seed = seedText.trim() === "" ? Date.now() : Number(seedText);
    if (!Number.isInteger(seed)) { setError("Seed must be a whole number."); return; }
    setError(null);
    setSeedText(String(seed));
    setWs(buildWorksheet({ skills: selected, count: n, seed, kernel }));
  };

  const downloadPdf = () => {
    if (ws) void downloadWorksheetPdf(ws, showKey);
  };

  return (
    <section className="space-y-6" aria-label="Printable worksheet">
      <div className="no-print space-y-4 rounded-2xl bg-[#131a26] p-6 ring-1 ring-white/10">
        <h2 className="text-lg font-semibold">Printable worksheet</h2>
        <fieldset>
          <legend className="mb-2 text-sm text-slate-400">Skills (unlocked only)</legend>
          <div className="flex flex-wrap gap-3">
            {unlocked.map((s) => (
              <label key={s} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={selected.includes(s)} onChange={() => toggle(s)} />
                {SKILL_LABEL[s]}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-wrap gap-4">
          <label className="flex flex-col gap-1 text-sm">
            Count ({MIN_COUNT}–{MAX_COUNT})
            <input className="field w-28" type="number" min={MIN_COUNT} max={MAX_COUNT} value={count} onChange={(e) => setCount(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Seed (blank = now)
            <input className="field w-40" type="number" value={seedText} placeholder="auto" onChange={(e) => setSeedText(e.target.value)} />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-primary" onClick={generate}>Generate</button>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={showKey} onChange={(e) => setShowKey(e.target.checked)} />
            Answer key
          </label>
          <button type="button" className="btn" onClick={() => window.print()} disabled={!ws}>Print</button>
          <button type="button" className="btn" onClick={downloadPdf} disabled={!ws}>Download PDF</button>
        </div>
        {error && <p role="alert" className="text-sm text-amber-300">{error}</p>}
      </div>

      {ws && (
        <article className="worksheet-print rounded-2xl bg-[#131a26] p-6 ring-1 ring-white/10">
          <h3 className="text-xl font-semibold">{ws.title}</h3>
          <p className="mb-4 text-sm text-slate-400">Seed {ws.seed} · {ws.items.length} items</p>
          <p className="mb-6 text-sm">Name: <span className="inline-block w-72 border-b border-current" /></p>
          <ol className="space-y-5">
            {ws.items.map((it) => (
              <li key={it.n} className="worksheet-item font-mono">
                <span className="mr-2">{it.n}.</span>
                <span>{it.prompt}</span>
                {showKey ? (
                  <span className="ml-3 font-semibold text-sky-300">= {it.answer}</span>
                ) : (
                  <span className="ml-3 inline-block w-48 border-b border-current align-bottom">&nbsp;</span>
                )}
              </li>
            ))}
          </ol>
        </article>
      )}
    </section>
  );
}
