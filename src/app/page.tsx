"use client";

import { useEffect, useState } from "react";
import { AuthProvider, useAuth } from "@/components/auth/AuthProvider";
import { LandingPage, LevelsPage } from "@/components/auth/LandingPage";
import SignInForm from "@/components/auth/SignInForm";
import SignUpForm from "@/components/auth/SignUpForm";
import { StudioProvider, useStudio } from "@/components/StudioProvider";
import LearnHub from "@/components/learn/LearnHub";
import { CurrentLevelCard } from "@/components/auth/CurrentLevelCard";
import PracticePanel from "@/components/practice/PracticePanel";
import ReportSuite from "@/components/report/ReportSuite";
import AssignmentsPanel from "@/components/assignments/AssignmentsPanel";
import SettingsPanel from "@/components/settings/SettingsPanel";
import AdminPanel from "@/components/admin/AdminPanel";
import { SKILL_LABEL, SKILL_STAGE } from "@/lib/skills";

const PORTIONS = [
  { id: "learn", label: "Learn" },
  { id: "practice", label: "Practice" },
  { id: "assignments", label: "Assignments" },
  { id: "report", label: "Report" },
  { id: "settings", label: "Settings" },
] as const;
const ADMIN_TAB = { id: "admin", label: "Admin" } as const;
type PortionId = (typeof PORTIONS)[number]["id"] | typeof ADMIN_TAB.id;

// Learn module that opens for each stage (see src/content/learn.ts).
const STAGE_MODULE: Record<number, string> = { 1: "foundations", 2: "stage2", 3: "stage3", 4: "stage4", 5: "stage5" };

type PublicView = "landing" | "levels" | "signup" | "signin";

export default function Page() {
  return (
    <AuthProvider>
      <Gate />
    </AuthProvider>
  );
}

// Signed out: public pages. Signed in: the studio, which is the only place StudioProvider (and /api/state) mounts.
function Gate() {
  const { status, refresh } = useAuth();
  const [view, setView] = useState<PublicView>("landing");

  if (status === "loading") return <main className="p-6 text-slate-400" aria-live="polite">Loading…</main>;
  if (status === "signedIn") {
    return (
      <StudioProvider>
        <Shell />
      </StudioProvider>
    );
  }

  const back = () => setView("landing");
  const toSignUp = () => setView("signup");
  const toSignIn = () => setView("signin");
  // Forms reset the view to the landing page on success; AuthProvider.refresh moves us into the studio.
  const done = () => { setView("landing"); void refresh(); };

  if (view === "levels") return <LevelsPage onSignUp={toSignUp} onBack={back} />;
  if (view === "signup" || view === "signin") {
    return (
      <main className="mx-auto max-w-5xl space-y-6 p-6">
        <button type="button" className="btn min-h-10" onClick={back}>← Back to home</button>
        {view === "signup"
          ? <SignUpForm onSuccess={done} onSignIn={toSignIn} />
          : <SignInForm onSuccess={done} onSignUp={toSignUp} />}
      </main>
    );
  }
  return <LandingPage onSignUp={toSignUp} onSignIn={toSignIn} onLevels={() => setView("levels")} onDemo={done} />;
}

function Shell() {
  const [portion, setPortion] = useState<PortionId>("learn");
  useEffect(() => {
    const go = (e: Event) => setPortion((e as CustomEvent<PortionId>).detail);
    window.addEventListener("studio:navigate", go);
    return () => window.removeEventListener("studio:navigate", go);
  }, []);
  const { state, status, message } = useStudio();
  const { user, signOut } = useAuth();
  const tabs = user?.role === "admin" ? [...PORTIONS, ADMIN_TAB] : PORTIONS;
  // Same rule as assignmentLevel in src/lib/assignments.ts, inlined because that module imports node:crypto.
  const level = state ? Math.max(1, ...state.unlocked.map((s) => SKILL_STAGE[s])) : null;
  return (
    <main className="mx-auto max-w-7xl space-y-6 p-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-4">
          <h1 className="text-2xl font-semibold tracking-tight">Mental Math Atelier</h1>
          <nav role="tablist" aria-label="Portions" className="flex flex-wrap gap-2">
            {tabs.map((p) => (
              <button key={p.id} role="tab" aria-selected={portion === p.id} onClick={() => setPortion(p.id)}
                className={`min-h-10 rounded-lg px-4 py-2 text-sm ${portion === p.id ? "bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/40" : "bg-[#131a26] text-slate-400 ring-1 ring-white/10 hover:text-slate-200"}`}>
                {p.label}
              </button>
            ))}
          </nav>
        </div>
        <div className="space-y-2 text-right text-xs text-slate-400" aria-live="polite">
          <p className="text-sm text-slate-200">{user?.name} · Stage {level ?? "…"}</p>
          {state && <p>Active: <span className="text-slate-300">{SKILL_LABEL[state.activeSkill]}</span></p>}
          <p>{status === "saved" ? "Saved" : status === "loading" ? "Loading…" : status === "offline" ? "Offline copy" : "Error"}</p>
          {message && <p className="max-w-sm text-amber-300">{message}</p>}
          <button type="button" className="btn min-h-10" onClick={() => void signOut()}>Sign out</button>
        </div>
      </header>

      {portion === "learn" && (state && level !== null
        ? <CurrentLevelCard level={level} skills={state.skills} />
        : null)}
      {portion === "learn" && (state
        ? <LearnHub key={level} startModuleId={STAGE_MODULE[level ?? 1]} />
        : <p className="text-slate-400">Loading your level…</p>)}
      {portion === "practice" && <PracticePanel onOpenLearn={() => setPortion("learn")} />}
      {portion === "assignments" && <AssignmentsPanel />}
      {portion === "report" && <ReportSuite />}
      {portion === "settings" && <SettingsPanel />}
      {portion === "admin" && user?.role === "admin" && <AdminPanel />}
    </main>
  );
}
