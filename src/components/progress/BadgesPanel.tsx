"use client";

import { useStudio } from "../StudioProvider";
import { badgesFor } from "@/lib/badges";

// Badge state is written as text ("Earned" / "Locked"), not colour alone.
export default function BadgesPanel() {
  const { state } = useStudio();
  if (!state) return null;
  const badges = badgesFor(state);
  const earned = badges.filter((b) => b.earned).length;
  return (
    <section className="space-y-3" aria-label="Badges">
      <div className="flex items-baseline justify-between">
        <h2 className="text-lg font-semibold">Badges</h2>
        <p className="text-sm text-slate-400">{earned} of {badges.length} earned</p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {badges.map((b) => (
          <li key={b.id} className="rounded-xl bg-[#131a26] p-4 ring-1 ring-white/10">
            <p className="font-medium">{b.title}</p>
            <p className="mt-1 text-xs text-slate-400">{b.description}</p>
            <p className="mt-2 text-sm">
              <span className={b.earned ? "font-semibold text-emerald-300" : "text-slate-400"}>{b.earned ? "Earned" : "Locked"}</span>
              <span className="text-slate-400"> · {b.progressText}</span>
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
