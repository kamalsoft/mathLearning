import type { Metadata } from "next";
import Link from "next/link";
import { FAQ } from "@/lib/faq";

export const metadata: Metadata = {
  title: "Help & FAQ · Mental Math Atelier",
  description: "How to get started with Mental Math Atelier, and answers to common questions.",
};

const STEPS = [
  "Learn: read the lesson for your current stage. Each rule card has a worked example.",
  "Practice: answer drills for your active skill. Your progress is saved as you go.",
  "Assignments: print or download a sheet built from your level, complete it, then check your answers.",
  "Report: see your mastery, error patterns and attempt history.",
];

export default function HelpPage() {
  return (
    <main className="mx-auto max-w-3xl space-y-8 p-6">
      <header className="space-y-3">
        <Link href="/" className="btn inline-flex min-h-10 items-center">← Back to Mental Math Atelier</Link>
        <h1 className="text-2xl font-semibold tracking-tight">Help &amp; FAQ</h1>
      </header>

      <section aria-labelledby="getting-started" className="space-y-3 rounded-xl bg-[#131a26] p-6 ring-1 ring-white/10">
        <h2 id="getting-started" className="text-lg font-semibold">Getting started</h2>
        <ol className="list-decimal space-y-2 pl-5 text-slate-300">
          {STEPS.map((s) => <li key={s}>{s}</li>)}
        </ol>
      </section>

      <section aria-labelledby="faq-title" className="space-y-3">
        <h2 id="faq-title" className="text-lg font-semibold">Frequently asked questions</h2>
        {FAQ.map((item) => (
          <details key={item.q} className="group rounded-xl bg-[#131a26] p-4 ring-1 ring-white/10">
            <summary className="cursor-pointer min-h-10 font-medium text-slate-100">{item.q}</summary>
            <p className="pt-2 text-slate-300">{item.a}</p>
          </details>
        ))}
      </section>

      <section aria-labelledby="account-help" className="space-y-2 rounded-xl bg-[#131a26] p-6 ring-1 ring-white/10">
        <h2 id="account-help" className="text-lg font-semibold">Account questions</h2>
        <p className="text-slate-300">For sign-in problems, approval, password help or changes to your account, contact your administrator.</p>
      </section>
    </main>
  );
}
