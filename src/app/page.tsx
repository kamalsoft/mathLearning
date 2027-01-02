"use client";

import { useEffect, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import type { DemoAccessConfig, DemoSection } from "@/lib/demoAccess";
import { demoItemsShown, demoSectionShown } from "@/lib/demoAccess";
import { AuthProvider, useAuth } from "@/components/auth/AuthProvider";
import { LandingPage, LevelsPage } from "@/components/auth/LandingPage";
import DemoDetailsPage from "@/components/auth/DemoDetailsPage";
import SignInForm from "@/components/auth/SignInForm";
import SignUpForm from "@/components/auth/SignUpForm";
import { StudioProvider, useStudio, type Status } from "@/components/StudioProvider";
import { STAGE_CARDS } from "@/components/auth/LandingPage";
import { nextUnlockText } from "@/lib/nextUnlock";
import LearnHub from "@/components/learn/LearnHub";
import { sectionStatuses } from "@/lib/sections";
import { firstOpenModule, moduleProgress, moduleStatuses } from "@/lib/learnOrder";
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

const SYNC_TEXT: Record<Status, string> = {
  loading: "Loading your progress…",
  saving: "Saving…",
  saved: "All changes saved",
  offline: "Saved on this device. Will sync when the server is reachable.",
  error: "Couldn't save. Try again.",
  refused: "Some changes are not saved on the server yet. See Details.",
};
const SYNC_TONE: Record<Status, string> = {
  loading: "text-slate-400",
  saving: "text-sky-300",
  saved: "text-emerald-300",
  offline: "text-amber-300",
  error: "text-rose-300",
  refused: "text-amber-300",
};


type PublicView = "landing" | "levels" | "signup" | "signin" | "demo";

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
  if (view === "demo") return <DemoDetailsPage onBack={back} onStarted={done} />;
  if (view === "signup" || view === "signin") {
    return (
      <main className="mx-auto max-w-5xl space-y-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button type="button" className="btn min-h-10" onClick={back}>← Back to home</button>
          <Link href="/help" className="btn inline-flex min-h-10 items-center">Help &amp; FAQ</Link>
        </div>
        {view === "signup"
          ? <SignUpForm onSuccess={done} onSignIn={toSignIn} />
          : <SignInForm onSuccess={done} onSignUp={toSignUp} />}
      </main>
    );
  }
  return <LandingPage onSignUp={toSignUp} onSignIn={toSignIn} onLevels={() => setView("levels")} onDemo={() => setView("demo")} />;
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
  // Demo visitors only: which sections the admin has opened. Until it loads, every demo section stays closed (fail closed).
  const [demoAccess, setDemoAccess] = useState<DemoAccessConfig | null>(null);
  const [demoAccessFailed, setDemoAccessFailed] = useState(false);
  const [demoAccessTry, setDemoAccessTry] = useState(0);
  useEffect(() => {
    const go = (e: Event) => setPortion((e as CustomEvent<PortionId>).detail);
    window.addEventListener("studio:navigate", go);
    return () => window.removeEventListener("studio:navigate", go);
  }, []);
  // The open tab lives in the URL hash (#practice), so a reload or a shared link reopens the same tab.
  useEffect(() => {
    const ids: string[] = [...PORTIONS.map((p) => p.id), ADMIN_TAB.id];
    const fromHash = () => {
      const h = window.location.hash.slice(1);
      if (ids.includes(h)) setPortion(h as PortionId);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);
  useEffect(() => {
    if (window.location.hash.slice(1) !== portion) window.history.replaceState(null, "", `#${portion}`);
  }, [portion]);
  const { state, status, message, rules, path } = useStudio();
  const { user, signOut } = useAuth();
  const tabs = user?.role === "admin" ? [...PORTIONS, ADMIN_TAB] : PORTIONS;
  const isDemo = user?.isDemo === true;
  useEffect(() => {
    if (!isDemo) return;
    setDemoAccessFailed(false);
    fetch("/api/demo-access")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`demo access ${r.status}`))))
      .then((j: DemoAccessConfig) => setDemoAccess(j))
      .catch(() => setDemoAccessFailed(true));
  }, [isDemo, demoAccessTry]);
  // ARIA tabs keyboard pattern: arrows and Home/End move focus and select the tab (automatic activation).
  const onTabKey = (e: KeyboardEvent<HTMLElement>) => {
    const ids = tabs.map((t) => t.id);
    const i = ids.indexOf(portion);
    const next = e.key === "ArrowRight" ? (i + 1) % ids.length
      : e.key === "ArrowLeft" ? (i - 1 + ids.length) % ids.length
      : e.key === "Home" ? 0
      : e.key === "End" ? ids.length - 1
      : -1;
    if (next < 0) return;
    e.preventDefault();
    setPortion(ids[next]);
    document.getElementById(`portion-tab-${ids[next]}`)?.focus();
  };
  // On phones the tab strip scrolls sideways; bring the active tab into view.
  useEffect(() => { document.getElementById(`portion-tab-${portion}`)?.scrollIntoView({ block: "nearest", inline: "nearest" }); }, [portion]);
  const isLocked = (id: PortionId) => isDemo && id !== "admin" && !demoSectionShown(demoAccess, id as DemoSection);
  const lockedHere = isLocked(portion);
  const demoPending = isDemo && demoAccess === null;
  // Demo visitors see only the items the admin ticked (none until the config loads); everyone else sees all of them.
  const demoList = (section: DemoSection) => demoItemsShown(demoAccess, section);
  const demoItems = isDemo ? { learn: demoList("learn"), practice: demoList("practice"), assignments: demoList("assignments"), report: demoList("report"), settings: demoList("settings") } : null;
  // Same rule as assignmentLevel in src/lib/assignments.ts, inlined because that module imports node:crypto.
  const level = state ? Math.max(1, ...state.unlocked.map((s) => SKILL_STAGE[s])) : null;
  // Learn opens at the first module not yet complete (from the section gate); demo visitors always start at Foundations.
  const learnStatuses = state ? moduleStatuses(sectionStatuses(state, rules, path, isDemo)) : [];
  const startModule = isDemo || !state ? "foundations" : firstOpenModule(moduleProgress(sectionStatuses(state, rules, path, isDemo)));
  const stageTitle = STAGE_CARDS.find((c) => c.stage === level)?.title;
  const nextText = state ? nextUnlockText(state, rules, path) : null;
  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 p-4 md:p-6">
      <header className="space-y-3">
        <h1 className="sr-only">Mental Math Atelier</h1>
        <div className="flex flex-wrap items-center gap-3">
          <nav role="tablist" aria-label="Portions" className="-mx-1 flex w-full min-w-0 gap-2 overflow-x-auto px-1 pb-1 md:mx-0 md:w-auto md:shrink-0 md:flex-wrap md:overflow-visible md:p-0" onKeyDown={onTabKey}>
            {tabs.map((p) => {
              const off = isLocked(p.id);
              return (
                <button key={p.id} id={`portion-tab-${p.id}`} role="tab" aria-selected={portion === p.id} aria-controls="portion-panel" tabIndex={portion === p.id ? 0 : -1}
                  aria-disabled={off ? "true" : undefined} onClick={() => setPortion(p.id)}
                  className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-4 py-2 text-sm ${portion === p.id ? "bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/40" : "bg-[#131a26] text-slate-400 ring-1 ring-white/10 hover:text-slate-200"} ${off ? "opacity-50" : ""}`}>
                  {off && <LockIcon />}
                  {p.label}
                </button>
              );
            })}
          </nav>
        <div className="card order-last flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 text-sm text-slate-300 md:order-none md:w-auto md:min-w-0 md:flex-1">
          <span className="text-slate-200">Stage {level ?? "…"}{stageTitle && <span className="text-slate-400"> · {stageTitle}</span>}</span>
          <span role="status" aria-live="polite" title={message ?? undefined} className={`font-medium ${SYNC_TONE[status]}`}>{SYNC_TEXT[status]}</span>
          <details className="text-xs text-slate-400">
            <summary className="min-h-10 cursor-pointer py-2 text-slate-300">Progress details</summary>
            <div className="space-y-1 pb-2">
              {state && <p>Active skill: <span className="text-slate-200">{SKILL_LABEL[state.activeSkill]}</span></p>}
              {nextText && <p className="text-slate-300">{nextText}</p>}
              {message && <p className="break-words">{message}</p>}
            </div>
          </details>
        </div>
          <div className="flex flex-wrap items-center gap-2 md:shrink-0">
            <span className="px-1 text-sm font-medium text-slate-100">{user?.name}</span>
            <button type="button" className="btn min-h-10" onClick={() => void signOut()}>Sign out</button>
          </div>
        </div>
      </header>

      <div id="portion-panel" role="tabpanel" aria-labelledby={`portion-tab-${portion}`} className="space-y-6">
      {demoPending && (
        <section aria-live="polite" className="space-y-3 rounded-xl bg-[#131a26] p-6 text-center ring-1 ring-white/10">
          {demoAccessFailed ? (
            <>
              <p className="text-slate-300">Demo access is not available right now.</p>
              <button type="button" className="btn min-h-10" onClick={() => setDemoAccessTry((n) => n + 1)}>Try again</button>
            </>
          ) : <p className="text-slate-400">Loading your demo…</p>}
        </section>
      )}
      {!demoPending && lockedHere && <LockedSection label={tabs.find((t) => t.id === portion)?.label ?? ""} />}
      {!demoPending && !lockedHere && portion === "learn" && (state
        ? <LearnHub key={`${level}`} startModuleId={startModule} statuses={learnStatuses} rules={rules} modules={demoItems ? LEARN_MODULES.filter((m) => demoItems.learn.includes(m.id)) : undefined} />
        : <p className="text-slate-400">Loading your level…</p>)}
      {!demoPending && !lockedHere && portion === "practice" && <PracticePanel onOpenLearn={() => setPortion("learn")} allowedSkills={demoItems ? (demoItems.practice as SkillId[]) : undefined} />}
      {!demoPending && !lockedHere && portion === "assignments" && <AssignmentsPanel demoItems={demoItems?.assignments} />}
      {!demoPending && !lockedHere && portion === "report" && <ReportSuite shown={demoItems?.report} />}
      {!demoPending && !lockedHere && portion === "settings" && <SettingsPanel shown={demoItems?.settings} />}
      {portion === "admin" && user?.role === "admin" && <AdminPanel />}
      </div>
    </main>
  );
}
