// Help center content for /help. Typed data plus the pure search used by the page and its tests.
// Numbers come from the code constants they describe, so the text cannot drift from the rules.
import { FAQ, pct, type FaqItem } from "@/lib/faq";
import { filterFaq, type FaqCategory, type FaqFilterCategory } from "@/lib/faqFilter";
import { DEFAULT_RULES } from "@/lib/rules";
import { FOUNDATIONS_ITEMS, FOUNDATIONS_PASS } from "@/lib/sections";
import { MASTERY_THRESHOLD, MASTERY_WINDOW } from "@/lib/skills";

const STAGE_DEFAULT = DEFAULT_RULES.stages[0];
const FOUNDATIONS_PASS_COUNT = Math.ceil(FOUNDATIONS_PASS * FOUNDATIONS_ITEMS);

export type HelpSectionId =
  | "start" | "guides" | "questions" | "progress" | "demo" | "accounts" | "troubleshooting" | "glossary" | "keyboard" | "stuck";

export interface HelpSection { id: HelpSectionId; title: string; intro: string }

export const HELP_SECTIONS: HelpSection[] = [
  { id: "start", title: "Start here", intro: "Each link goes to the home page. Then choose the tab named on the link." },
  { id: "guides", title: "How-to guides", intro: "Step-by-step tasks. Each guide names the tab to open and what you should see there." },
  { id: "questions", title: "Common questions", intro: "Short answers about the app, the demo, accounts and the Report." },
  { id: "progress", title: "Understanding your progress", intro: "What the sync messages mean, and what Locked means." },
  { id: "demo", title: "Demo visitors", intro: "What the demo is, what it keeps, and what the administrator switches off." },
  { id: "accounts", title: "Accounts", intro: "Sign up, waiting for approval, sign in and sign out." },
  { id: "troubleshooting", title: "Troubleshooting", intro: "Common problems, and the fix for each one." },
  { id: "glossary", title: "Glossary", intro: "Short meanings for the words used in the app, in A to Z order." },
  { id: "keyboard", title: "Keyboard and accessibility", intro: "Keys that move around the app, and display settings." },
  { id: "stuck", title: "Still stuck?", intro: "" },
];

// Start here: each card links to the home page, where the tabs are.
export interface StartCard { title: string; text: string; href: string; linkText: string }
export const START_CARDS: StartCard[] = [
  { title: "Start a drill", text: "Answer practice questions one at a time and get your result after each answer.", href: "/", linkText: "Open the Practice tab" },
  { title: "Read a lesson", text: "Learn each rule from a worked example, then step through it with the walkthrough.", href: "/", linkText: "Open the Learn tab" },
  { title: "Check your report", text: "See which skills are mastered and which mistakes keep coming back.", href: "/", linkText: "Open the Report tab" },
];

export type HelpTab = "Learn" | "Practice" | "Report" | "Settings";
export interface Guide { id: string; title: string; category: FaqCategory; tab: HelpTab; youSee: string; steps: string[] }
export const GUIDES: Guide[] = [
  {
    id: "first-drill",
    title: "How to start your first drill",
    category: "Practice",
    tab: "Practice",
    youSee: "A question, a box labelled Your answer, and the result after you choose Submit.",
    steps: [
      "Open the home page. The tabs are Learn, Practice, Assignments, Report and Settings.",
      "Choose the Practice tab.",
      "Choose Start a drill. One question appears.",
      "Type your answer in the box labelled Your answer, then choose Submit.",
      "Read the result, then choose Next → for the next question.",
    ],
  },
  {
    id: "lesson-walkthrough",
    title: "How to read a lesson and use the walkthrough",
    category: "Getting started",
    tab: "Learn",
    youSee: "A heading that reads Step (number) of (total), the Play and Pause buttons, and a Steps list.",
    steps: [
      "Choose the Learn tab.",
      "Open a lesson in the section that is open. A lesson explains a rule and gives a worked example.",
      "Find the walkthrough. Its heading reads Step (number) of (total) with the title of the step.",
      "Choose Play to run the steps one after another, or Pause to stop.",
      "Choose Next → or ← Previous to move one step. Choose Restart to go back to step 1.",
      "Choose a step number in the Steps list to jump to that step.",
      "With the walkthrough focused, press the Right arrow key for the next step or the Left arrow key for the previous one.",
    ],
  },
  {
    id: "unlock-next",
    title: "How to unlock the next stage or section",
    category: "Practice",
    tab: "Learn",
    youSee: "Each section below the one before it. A section that is still closed says Locked and what opens it.",
    steps: [
      "Choose the Learn tab. The sections appear in this order, and each one opens after the one before it:",
      "Foundations, the first section.",
      "Stage 1 Foundations.",
      "Stage 2 Verification.",
      "Stage 3 UT two-finger.",
      "Stage 4 Division & squares.",
      "Stage 5 Hybrid shortcuts.",
      "Errors and Remediations, the last section.",
      `Start with Foundations. Choose Start the Foundations check. It has ${FOUNDATIONS_ITEMS} questions and the pass mark is ${pct(FOUNDATIONS_PASS)} (${FOUNDATIONS_PASS_COUNT} of ${FOUNDATIONS_ITEMS}).`,
      "Choose Submit to send your answers. If you do not pass, choose New set of 10 and try again as often as you like.",
      `A stage opens when the stage before it is complete. Each skill in a stage needs at least ${STAGE_DEFAULT.minAttemptsPerSkill} drills and ${pct(STAGE_DEFAULT.masteryThreshold)} right in its last ${STAGE_DEFAULT.masteryWindow} drills. These are the default targets, and the administrator can change them for each stage.`,
      "Errors and Remediations opens after Stage 5. It is complete when no error is still open.",
      "If a section stays locked, ask your administrator. The administrator can open the next stage or section, and the change is recorded with their name and the time.",
    ],
  },
  {
    id: "settings",
    title: "How to use Settings",
    category: "Account",
    tab: "Settings",
    youSee: "Light, Dark and System as radio buttons, with a line under them that shows the theme you are seeing.",
    steps: [
      "Choose the Settings tab.",
      "Under Appearance, choose Light, Dark or System. Each choice is a radio button with a short description.",
      "System follows the light or dark setting of your device.",
      "Your choice is saved to your account. The line under the choices shows which theme you are seeing.",
      "Demo visitors always see Light. Sign up to choose Dark or System.",
    ],
  },
  {
    id: "report",
    title: "How to read your Report",
    category: "Report",
    tab: "Report",
    youSee: "A Stage map where each stage says Current, Unlocked or Locked, then Skill mastery below it.",
    steps: [
      "Choose the Report tab. If you have not done a drill yet, it says Start a drill to see your report.",
      "Read the Stage map. It shows the stage you are on and how many skills in it are mastered. Each stage is labelled Current, Unlocked or Locked.",
      `Read Skill mastery. A skill is mastered when ${pct(MASTERY_THRESHOLD)} or more of its last ${MASTERY_WINDOW} drills are right.`,
      "Read the Error heatmap. It lists the kinds of mistake you have made and how many are still open. Choose one to see its explanation, then choose Close.",
      "Read Attempt history at the bottom for your past sessions.",
    ],
  },
  {
    id: "details",
    title: "How to change your details",
    category: "Account",
    tab: "Settings",
    youSee: "A Save button that says Saving… while your change is sent.",
    steps: [
      "Choose the Settings tab, then find the Account part.",
      "Change your Name.",
      "Change your profile: Age band, Study level, Goal (optional), Daily minutes or Time zone.",
      "Choose Save. The button says Saving… while your change is sent.",
      "Your email is shown in Account but cannot be changed here. Contact your administrator to change it.",
    ],
  },
];

export interface ProgressNote { message: string; meaning: string; fix: string }
// The sync messages are the exact text shown in the header (see SYNC_TEXT in src/app/page.tsx).
export const PROGRESS_NOTES: ProgressNote[] = [
  { message: "Loading your progress…", meaning: "The app is fetching your saved progress.", fix: "Wait a moment. If it does not finish, reload the page." },
  { message: "Saving…", meaning: "Your change is being sent to the server.", fix: "Wait for the message to change. Do not close the tab until it does." },
  { message: "All changes saved", meaning: "The server has your latest change.", fix: "Nothing to do." },
  { message: "Saved on this device. Will sync when the server is reachable.", meaning: "The server could not be reached, so your change is kept in this browser.", fix: "Keep working. The app sends the change when the server is reachable again." },
  { message: "Couldn't save. Try again.", meaning: "The server did not save this change.", fix: "Check your internet connection, then make the change again. Your saved progress is kept." },
  { message: "Your saved progress was kept. Some changes were not allowed yet.", meaning: "A change asked for something the server does not allow yet, so the server's copy is used.", fix: "Read the Locked message on the section. Finish the section before it first." },
];

export interface LockedNote { title: string; text: string }
export const LOCKED_NOTES: LockedNote[] = [
  { title: "What Locked means", text: "A section or stage is Locked when the one before it is not complete yet. The section says what opens it, for example Complete Stage 1 to open Stage 2." },
  { title: "What opens the next level", text: "Finish the section before it. Foundations is open first. Stage 1 opens when the Foundations check is passed, and each later stage opens when the stage before it is complete. The administrator can also open the next stage or section." },
  { title: "Where you see it", text: "In the Learn section list, in the Stage map on the Report tab, and on the badges list, where a badge you have not earned says Locked." },
];

export interface NoteItem { title: string; text: string }
export const DEMO_NOTES: NoteItem[] = [
  { title: "What the demo is", text: "A try-out account. Choose Try the demo on the home page and fill in the short details form. No password is needed." },
  { title: "What is saved", text: "Progress in your demo account, which starts with sample progress. Demo progress is not kept for later." },
  { title: "When it resets", text: "Each time you start the demo you get a new demo account. A demo account older than 24 hours is removed when a new demo starts." },
  { title: "What the administrator controls", text: "The administrator chooses which sections visitors see (Learn, Practice, Assignments, Report and Settings) and which items inside them. A switched-off item shows as Locked for visitors." },
  { title: "Which sections are on", text: "By default Learn and Practice are on. Assignments, Report and Settings are off unless the administrator turns them on. A switched-off item shows as Locked. Stage locks do not apply in the demo." },
  { title: "Assignments in the demo", text: "Demo visitors cannot submit or upload an answer sheet. Where a section is off, it says Available after you sign up to the app. Sign up for the full app." },
];

export const ACCOUNT_NOTES: NoteItem[] = [
  { title: "Sign up", text: "Choose Sign up on the home page. Fill in Name, Email, Password and the profile fields, then send the form." },
  { title: "Waiting for approval", text: "A new account waits for the administrator to approve it. Until then you cannot sign in, and the sign-in message says: Your account is waiting for approval from the administrator. Approved accounts can sign in straight away." },
  { title: "Not approved", text: "This account was not approved. Contact the administrator." },
  { title: "Sign in", text: "Choose Sign in, enter your Email and Password, then choose Sign in again to open the app. If you have no account yet, choose New here? Sign up." },
  { title: "Sign out", text: "Choose the Settings tab, then choose Sign out." },
  { title: "Paused or disabled", text: "If your account is paused or disabled, sign-in shows a message that says Contact the administrator. Only the administrator can change this." },
];

export interface TroubleItem { problem: string; fix: string }
export const TROUBLESHOOTING: TroubleItem[] = [
  { problem: "Couldn't save. Try again.", fix: "Check that your device is connected to the internet. Your saved progress is kept. Make the change again once the connection is back." },
  { problem: "A section is Locked", fix: "Read the sentence under the section name. It says what to finish first. Complete that section, or ask your administrator to open it." },
  { problem: "A skill is not available in the demo", fix: "The administrator turns each skill on or off for demo visitors. A switched-off skill shows as Locked. Sign up for the full app to practise it." },
  { problem: "A page looks empty", fix: "Check which tab is selected. The Report is empty until you do a drill, so choose Start a drill on the Practice tab. If the page is still empty, reload it." },
  { problem: "The screen is stale after sign-in", fix: "Reload the page. If it still shows the old screen, sign out in Settings, then sign in again." },
  { problem: "Your account cannot sign in", fix: "The sign-in message says why. If it says: This account was not approved. Contact the administrator. Paused or disabled accounts also need the administrator." },
];

export interface GlossaryTerm { term: string; meaning: string }
// Kept in A to Z order (ignoring capitals). The test checks this order.
export const GLOSSARY: GlossaryTerm[] = [
  { term: "Demo", meaning: "A try-out account with sample progress. Choose Try the demo on the home page to start one." },
  { term: "Drill", meaning: "One practice question. You answer it, and the app marks it and updates your progress." },
  { term: "Eleven Rule", meaning: "An addition check where a tick is counted each time a running total reaches 11." },
  { term: "errorTag", meaning: "A short label for a kind of mistake, such as missed odd plus 5. The Report counts them in the Error heatmap." },
  { term: "Foundations", meaning: "The first section on the Learn tab. Pass its check to open Stage 1." },
  { term: "Leading 0", meaning: "A 0 written in front of a number, so each digit has a neighbour to its right. Stage 1 uses it." },
  { term: "Locked", meaning: "A section or stage you cannot open yet. The sentence under it says what to finish first." },
  { term: "Mastery", meaning: `A skill is mastered when ${pct(MASTERY_THRESHOLD)} or more of its last ${MASTERY_WINDOW} drills are right.` },
  { term: "mod 9 check", meaning: "A check that compares the digit sums of the numbers and the answer, to test a result." },
  { term: "Remediation", meaning: "A short diagram or hint that shows how to fix a mistake you keep making." },
  { term: "Section", meaning: "One part of the Learn tab, such as Foundations or Stage 2 Verification. Sections open in order." },
  { term: "Skill", meaning: "One multiplier you practise, such as ×11 (Tier 1)." },
  { term: "Stage", meaning: "One of the five levels of the method, from Stage 1 Foundations to Stage 5 Hybrid shortcuts." },
  { term: "Sync status", meaning: "The short message in the header that says whether your latest change is saving, saved or waiting to sync." },
  { term: "Tier", meaning: "A group of skills inside Stage 1: Tier 1 is ×2, ×11 and ×12, Tier 2 is ×5, ×6 and ×7, and Tier 3 is ×9, ×8, ×4 and ×3." },
  { term: "UT two-finger", meaning: "A one-line method for multi-digit multiplication that pairs outside and inside digits. It is taught in Stage 3." },
  { term: "Zero-hint streak", meaning: "The number of drills in a row you answer without using a hint." },
];

export interface KeyNote { keys: string; text: string }
export const KEYBOARD_NOTES: KeyNote[] = [
  { keys: "Tab and Shift + Tab", text: "Move between buttons, fields and links. A blue outline shows where you are." },
  { keys: "Left and Right arrow keys on the tabs", text: "Move between the tabs at the top of the home page: Learn, Practice, Assignments, Report and Settings." },
  { keys: "Left and Right arrow keys in a walkthrough", text: "Go back or forward one step while the walkthrough has focus." },
  { keys: "Enter or Space", text: "Press the button or link that has focus." },
  { keys: "Escape (administrators only)", text: "Closes the learner panel in the Admin tab. Other pop-ups, such as an error explanation, close with their Close button." },
  { keys: "Theme", text: "The app follows your Settings choice: Light, Dark or System. The demo always shows Light." },
  { keys: "Reduced motion", text: "When your device asks for reduced motion, the app skips the walkthrough step animation and turns off smooth scrolling and transitions." },
];

export const STILL_STUCK = "Contact your administrator. They can help with access, approval, pause, disable and anything the app does not explain. This app does not list a support email address.";

// Pure search used by the page: guides and FAQ items match the same query and category.
export function searchHelp(query: string, category: FaqFilterCategory = "All"): { guides: Guide[]; faq: FaqItem[] } {
  const needle = query.trim().toLowerCase();
  const guides = GUIDES.filter((g) => {
    if (category !== "All" && g.category !== category) return false;
    if (!needle) return true;
    return [g.title, ...g.steps].some((t) => t.toLowerCase().includes(needle));
  });
  return { guides, faq: filterFaq(FAQ, query, category) };
}
