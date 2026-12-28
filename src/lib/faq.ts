// Help & FAQ content for /help. Answers are checked against the code paths named in the comments; keep them in step when rules change.
// Numbers come from the constants in skills.ts, so the text cannot drift from the rules.
import type { FaqCategory } from "@/lib/faqFilter";
import { DECAY_ACCURACY, DECAY_HOURS, MASTERY_THRESHOLD, MASTERY_WINDOW } from "@/lib/skills";

export const pct = (x: number) => `${Math.round(x * 100)}%`;

export interface FaqItem { id: string; q: string; a: string; category: FaqCategory }

export const FAQ: FaqItem[] = [
  {
    id: "what-is-mma",
    category: "Getting started",
    q: "What is Mental Math Atelier?",
    a: "A mental-maths trainer based on the Trachtenberg method. It has four parts: Learn (explanations and diagrams), Practice (timed drills), Assignments (printable sheets) and Report (your progress).",
  },
  {
    id: "try-demo",
    category: "Demo",
    q: "How do I try the demo?",
    a: "Choose \"Try the demo\" on the home page and fill in the short form. No password is needed. The demo shows only the sections and items the administrator has switched on.",
  },
  {
    id: "demo-length",
    category: "Demo",
    q: "How long does a demo last?",
    a: "Each time you start the demo you get a new demo account with sample progress. Demo accounts older than 24 hours are removed when the next demo starts, so demo progress is not kept.",
  },
  {
    id: "demo-assignments",
    category: "Demo",
    q: "Can demo visitors submit assignments?",
    a: "No. Demo visitors can print or download sample sheets where the administrator allows it, but submitting or uploading an answer sheet is not offered in the demo.",
  },
  {
    id: "get-account",
    category: "Account",
    q: "How do I get an account?",
    a: "Choose Sign up on the home page. New accounts wait for an administrator to approve them. You can sign in once your account is accepted.",
  },
  {
    id: "cannot-sign-in",
    category: "Account",
    q: "Why can't I sign in?",
    a: "Sign-in is blocked while your account is waiting for approval, was not approved, is paused, or is disabled. The sign-in message says which. Contact your administrator.",
  },
  {
    id: "next-skill",
    category: "Practice",
    q: "How do I move to the next skill or stage?",
    a: `A skill is mastered when you have done the minimum number of drills and at least ${pct(MASTERY_THRESHOLD)} of your last ${MASTERY_WINDOW} drills are correct (the default targets). The next skill opens when the skill is mastered and the stage rules are met. The administrator can change these targets.`,
  },
  {
    id: "next-line",
    category: "Practice",
    q: "What does the \"Next:\" line in the header mean?",
    a: `It names the skill that opens next and what your active skill still needs, for example how many of your last ${MASTERY_WINDOW} drills must be right. It uses the targets the administrator has set.`,
  },
  {
    id: "saved-on-device",
    category: "Practice",
    q: "What does \"Saved on this device\" mean?",
    a: "Your progress is also kept in this browser. When the server cannot be reached, the header says it is saved on this device. It is sent to the server the next time a change is saved or the page reloads.",
  },
  {
    id: "report",
    category: "Report",
    q: "What does the Report show?",
    a: `A composite index and badges, skill mastery, an error heatmap, regression and decay alerts (skills not practised for more than ${DECAY_HOURS} hours, or below ${pct(DECAY_ACCURACY)} accuracy, are flagged), assignment tracking and attempt history.`,
  },
  {
    id: "theme",
    category: "Account",
    q: "Where do I change the theme?",
    a: "Open Settings and choose Appearance: Light, Dark or System. Your choice is saved to your account. The home page always uses the light theme.",
  },
  {
    id: "assignments",
    category: "Assignments",
    q: "How do assignments work?",
    a: "Each assignment is built from the skills at your current level. Open Assignments, print or download the sheet, complete it, then check your answers there.",
  },
];
