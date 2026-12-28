"use client";

import { useEffect, useState } from "react";
import type { DemoAccessConfig, DemoSection } from "@/lib/demoAccess";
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
import { SKILL_LABEL, SKILL_STAGE, type SkillId } from "@/lib/skills";
import { LEARN_MODULES } from "@/content/learn";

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
  // OAuth callbacks redirect to "/?auth_error=..."; open sign-in so the reason is shown.
  useEffect(() => { if (new URLSearchParams(window.location.search).has("auth_error")) setView("signin"); }, []);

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

// Lock icon for demo sections the admin has switched off. Decorative: the label carries the meaning.
function LockIcon() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
      <rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

const LOCKED_TEXT = "Available after you sign up to the app";

function LockedSection({ label }: { label: string }) {
  return (
    <section aria-labelledby="locked-section-title" className="space-y-2 rounded-xl bg-[#131a26] p-6 text-center ring-1 ring-white/10">
      <h2 id="locked-section-title" className="flex items-center justify-center gap-2 text-lg font-semibold text-slate-300">
        <LockIcon />{label}
      </h2>
      <p className="text-slate-400">{LOCKED_TEXT}</p>
    </section>
  );
}

function Shell() {
  const [portion, setPortion] = useState<PortionId>("learn");
  // Demo visitors only: which sections the admin has opened. Until it loads, nothing is greyed (the server still enforces).
  const [demoAccess, setDemoAccess] = useState<DemoAccessConfig | null>(null);
  useEffect(() => {
    const go = (e: Event) => setPortion((e as CustomEvent<PortionId>).detail);
    window.addEventListener("studio:navigate", go);
    return () => window.removeEventListener("studio:navigate", go);
  }, []);
  const { state, status, message } = useStudio();
  const { user, signOut } = useAuth();
  const tabs = user?.role === "admin" ? [...PORTIONS, ADMIN_TAB] : PORTIONS;
  const isDemo = user?.isDemo === true;
  useEffect(() => {
    if (!isDemo) return;
    fetch("/api/demo-access").then((r) => (r.ok ? r.json() : null)).then((j: DemoAccessConfig | null) => { if (j) setDemoAccess(j); }).catch(() => undefined);
  }, [isDemo]);
  const isLocked = (id: PortionId) => isDemo && demoAccess !== null && id !== "admin" && !demoAccess.sections[id as DemoSection];
  const lockedHere = isLocked(portion);
  // Demo visitors see only the items the admin ticked; everyone else sees all of them.
  const demoItems = isDemo && demoAccess !== null ? demoAccess.items : null;
  // Same rule as assignmentLevel in src/lib/assignments.ts, inlined because that module imports node:crypto.
  const level = state ? Math.max(1, ...state.unlocked.map((s) => SKILL_STAGE[s])) : null;
  return (
    <main className="mx-auto max-w-7xl space-y-6 p-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-4">
          <h1 className="text-2xl font-semibold tracking-tight">Mental Math Atelier</h1>
          <nav role="tablist" aria-label="Portions" className="flex flex-wrap gap-2">
            {tabs.map((p) => {
              const off = isLocked(p.id);
              return (
                <button key={p.id} role="tab" aria-selected={portion === p.id} aria-disabled={off ? "true" : undefined} onClick={() => setPortion(p.id)}
                  className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-4 py-2 text-sm ${portion === p.id ? "bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/40" : "bg-[#131a26] text-slate-400 ring-1 ring-white/10 hover:text-slate-200"} ${off ? "opacity-50" : ""}`}>
                  {off && <LockIcon />}
                  {p.label}
                </button>
              );
            })}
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

      {lockedHere && <LockedSection label={tabs.find((t) => t.id === portion)?.label ?? ""} />}
      {!lockedHere && portion === "learn" && (state && level !== null
        ? <CurrentLevelCard level={level} skills={state.skills} />
        : null)}
      {!lockedHere && portion === "learn" && (state
        ? <LearnHub key={level} startModuleId={isDemo ? "foundations" : STAGE_MODULE[level ?? 1]} modules={demoItems ? LEARN_MODULES.filter((m) => demoItems.learn.includes(m.id)) : undefined} />
        : <p className="text-slate-400">Loading your level…</p>)}
      {!lockedHere && portion === "practice" && <PracticePanel onOpenLearn={() => setPortion("learn")} allowedSkills={demoItems ? (demoItems.practice as SkillId[]) : undefined} />}
      {!lockedHere && portion === "assignments" && <AssignmentsPanel demoItems={demoItems?.assignments} />}
      {!lockedHere && portion === "report" && <ReportSuite shown={demoItems?.report} />}
      {!lockedHere && portion === "settings" && <SettingsPanel shown={demoItems?.settings} />}
      {portion === "admin" && user?.role === "admin" && <AdminPanel />}
    </main>
  );
}
