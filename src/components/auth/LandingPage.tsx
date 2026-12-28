"use client";

import { useState } from "react";
import Link from "next/link";
import { LandingHero } from "@/components/auth/LandingHero";
import { LevelBento } from "@/components/auth/LevelBento";
import { DemoLeadForm, type Willingness } from "@/components/auth/DemoLeadForm";

// Public pages shown before sign-in: the overview and the five level cards.
export const STAGE_CARDS = [
  { stage: 1, title: "Foundations", text: "Multiply by 2 to 12 one digit at a time, working right to left, with a leading 0 so every digit has a neighbour." },
  { stage: 2, title: "Verification", text: "The Eleven Rule for adding long columns, and the mod 9 check that catches most slips." },
  { stage: 3, title: "UT two-finger", text: "Multiply two-digit, three-digit and four-digit numbers in one line by pairing outside and inside digits." },
  { stage: 4, title: "Division & squares", text: "Divide by one digit with a working figure, and square numbers with the (a + b)² pattern." },
  { stage: 5, title: "Hybrid shortcuts", text: "Quick routes for ×25, ×125 and complements, checked against the earlier stages." },
] as const;

const METHOD = [
  ["Right to left.", "You start at the rightmost digit, so each answer digit depends only on digits you have already seen."],
  ["Leading 0.", "A 0 placed in front of a number gives the first digit a neighbour, so the same rule works in every column."],
  ["Eleven Rule.", "When you add a column, every full group of 11 counts as one tick, which makes long addition faster."],
  ["Mod 9 check.", "Add the digits of each number until one digit is left. Multiply the two check digits; the result must match the check digit of the answer."],
  ["UT two-finger method.", "Multiply outside pairs of digits, then inside pairs, in one line. The units digit stays and the tens digit carries on."],
  ["Division and squares.", "Divide with a working figure, one digit at a time, and square numbers by splitting them into parts."],
] as const;

export function LandingPage({ onSignUp, onSignIn, onLevels, onDemo }: { onSignUp: () => void; onSignIn: () => void; onLevels: () => void; onDemo: () => void }) {
  const [demoBusy, setDemoBusy] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);
  const [leadOpen, setLeadOpen] = useState(false);
  const [leadErrors, setLeadErrors] = useState<Record<string, string>>({});
  const [leadFormError, setLeadFormError] = useState<string | null>(null);

  // The demo account signs in without a password; onDemo then moves the page into the studio.
  // With a lead, the form is sent as the body so the server validates and saves it with the new demo account.
  async function tryDemo(lead?: { name: string; email: string; phone: string; willingness: Willingness; marketingConsent: boolean }) {
    setDemoBusy(true);
    setDemoError(null);
    setLeadErrors({});
    setLeadFormError(null);
    try {
      const body = lead ? { name: lead.name, email: lead.email, phone: lead.phone || null, willingness: lead.willingness, marketingConsent: lead.marketingConsent } : undefined;
      const res = await fetch("/api/auth/demo", {
        method: "POST",
        headers: body ? { "content-type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      if (res.status === 422 && lead) {
        const data = (await res.json().catch(() => ({}))) as { fields?: Record<string, string> };
        setLeadErrors(data.fields ?? {});
        setLeadFormError("Please check the highlighted fields.");
        return;
      }
      if (!res.ok) {
        if (lead) setLeadFormError("The demo is unavailable right now. Try again in a moment.");
        else setDemoError("The demo is unavailable right now. Try again in a moment.");
        return;
      }
      onDemo();
    } catch {
      const msg = "Could not reach the server. Check your connection and try again.";
      if (lead) setLeadFormError(msg); else setDemoError(msg);
    } finally {
      setDemoBusy(false);
    }
  }

  return (
    <div data-theme="light" className="theme-surface">
    <main className="landing-page mx-auto max-w-5xl space-y-16 p-6">
      <div className="flex justify-end">
        
      </div>
      <LandingHero onSignUp={onSignUp} onSignIn={onSignIn} onLevels={onLevels} />

      <div className="landing-edge demo-card-v3 min-w-0 rounded-2xl">
        <div className="landing-panel landing-inner min-w-0 p-5 sm:p-6">
          <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap gap-2">
                <span className="landing-chip landing-chip-current">No password</span>
                <span className="landing-chip landing-chip-locked">Resets on each start</span>
              </div>
              <h2 className="text-lg font-semibold text-slate-100">Want to look around first?</h2>
              <p className="text-sm text-slate-300">Try the demo to explore Learn and Practice. Sign up to unlock everything.</p>
            </div>
            <button type="button" className="btn btn-primary demo-card-v3-btn min-h-10 w-full shrink-0 gap-2 px-6 py-2.5 text-base font-semibold sm:w-auto" onClick={() => setLeadOpen(true)} disabled={demoBusy || leadOpen} aria-expanded={leadOpen}>
              <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" /></svg>
              {demoBusy ? "Starting demo…" : "Try the demo"}
            </button>
          </div>
          {leadOpen && (
            <DemoLeadForm
              busy={demoBusy}
              serverErrors={leadErrors}
              formError={leadFormError}
              onSubmit={(lead) => void tryDemo(lead)}
              onCancel={() => setLeadOpen(false)}
            />
          )}
          <p role="alert" className="mt-2 text-sm text-rose-300">{demoError}</p>
        </div>
      </div>

      <section aria-labelledby="method-title" className="min-w-0 space-y-5">
        <h2 id="method-title" className="landing-display text-3xl font-semibold text-slate-100">How the method works</h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {METHOD.map(([term, text]) => (
            <li key={term} className="landing-panel landing-lift min-w-0 rounded-2xl p-5 ring-1 ring-white/10">
              <span className="font-semibold text-sky-200">{term}</span> <span className="mt-2 block text-sm text-slate-300">{text}</span>
            </li>
          ))}
        </ul>
      </section>

      <StageCards />
    </main>
    </div>
  );
}

export function StageCards() {
  return (
    <section aria-labelledby="levels-title" className="min-w-0 space-y-6">
      <h2 id="levels-title" className="landing-display text-3xl font-semibold text-slate-100">The five levels</h2>
      <LevelBento items={STAGE_CARDS} />
    </section>
  );
}

// "See the levels" for visitors who are not signed in: the same cards with a sign-up call to action.
export function LevelsPage({ onSignUp, onBack }: { onSignUp: () => void; onBack: () => void }) {
  return (
    <div data-theme="light" className="theme-surface">
    <main className="mx-auto max-w-5xl space-y-8 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" className="btn min-h-10" onClick={onBack}>← Back to home</button>
        
      </div>
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold">Your learning levels</h1>
        <p className="text-slate-300">You start at Stage 1. Each stage unlocks when you reach the accuracy target for its skills. Sign up to begin at your level.</p>
      </div>
      <StageCards />
      <div>
        <button type="button" className="btn btn-primary min-h-10 px-5" onClick={onSignUp}>Sign up to start</button>
      </div>
    </main>
    </div>
  );
}
