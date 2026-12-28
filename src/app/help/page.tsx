import type { Metadata } from "next";
import Link from "next/link";
import { HelpCenter } from "@/components/help/HelpCenter";

export const metadata: Metadata = {
  title: "Help",
  description: "Start here, step-by-step guides, what the app messages mean, demo and account help, and a glossary.",
};

export default function HelpPage() {
  return (
    <main className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <header className="space-y-3">
        <Link href="/" className="inline-flex min-h-10 items-center text-sky-200 underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]">← Back to Mental Math Atelier</Link>
        <h1 className="text-2xl font-semibold tracking-tight">Help</h1>
        <p className="max-w-2xl text-slate-300">Step-by-step guides, what the sync messages and locks mean, and answers to common questions.</p>
      </header>

      <HelpCenter />
    </main>
  );
}
