// Pure assembly of the admin's per-learner report and the user-list summary. No file access here.
import type { LearnerState } from "@/core/types";
import type { PublicUser, UserStatus } from "./auth/userStore";
import { compositeIndex, type AttemptSummary, type CompositeIndex } from "./reportScoring";
import { decayAlerts, totalAttempts, type DecayAlert } from "./state";
import { isMastered, SKILL_LABEL, SKILL_ORDER, stageFor, type SkillId, type SkillProgress } from "./skills";
import type { PathConfig } from "./path";
import type { AssignmentStore } from "./assignmentTypes";
import { publicSubmission } from "./assignmentHttp";

export interface UserSummary { skillsMastered: number; drills: number; quizAttempts: number }

export function userSummary(state: LearnerState | null, quizAttempts: number): UserSummary {
  if (!state) return { skillsMastered: 0, drills: 0, quizAttempts };
  const skillsMastered = (Object.keys(state.skills) as SkillId[]).filter((s) => isMastered(state.skills[s])).length;
  return { skillsMastered, drills: totalAttempts(state), quizAttempts };
}

export interface SkillRow {
  skill: SkillId;
  label: string;
  stage: number;
  attempts: number;
  correct: number;
  accuracy: number | null;
  mastered: boolean;
  unlocked: boolean;
}

export interface AdminReport {
  user: Pick<PublicUser, "id" | "name" | "email" | "role" | "group" | "createdAt" | "lastSignInAt"> & { status: UserStatus };
  progress: null | {
    startedOn: string;
    activeSkill: SkillId;
    unlocked: SkillId[];
    skills: SkillRow[];
    openErrorTags: LearnerState["openErrorTags"];
    zeroHintStreak: number;
    bestZeroHintStreak: number;
    decayAlerts: DecayAlert[];
  };
  composite: CompositeIndex | null;
  attempts: AttemptSummary[];
  assignments: { id: string; title: string; level: number; skills: SkillId[]; createdAt: string; itemCount: number; submissions: ReturnType<typeof publicSubmission>[] }[];
}

export interface BuildAdminReportInput {
  user: PublicUser & { status?: UserStatus };
  state: LearnerState | null;
  attempts: AttemptSummary[] | null;
  assignments: AssignmentStore | null;
  now: Date;
  path?: PathConfig;
}

const row = (state: LearnerState, s: SkillId, path?: PathConfig): SkillRow => {
  const p: SkillProgress | undefined = state.skills[s];
  const attempts = p?.attempts ?? 0;
  const correct = p?.correct ?? 0;
  return {
    skill: s,
    label: SKILL_LABEL[s],
    stage: stageFor(s, path),
    attempts,
    correct,
    accuracy: attempts ? correct / attempts : null,
    mastered: isMastered(p),
    unlocked: state.unlocked.includes(s),
  };
};

export function buildAdminReport({ user, state, attempts, assignments, now, path }: BuildAdminReportInput): AdminReport {
  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      group: user.group ?? null,
      status: user.status ?? "approved",
      createdAt: user.createdAt,
      lastSignInAt: user.lastSignInAt ?? null,
    },
    progress: state && {
      startedOn: state.startedOn,
      activeSkill: state.activeSkill,
      unlocked: state.unlocked,
      skills: SKILL_ORDER.filter((s) => state.skills[s] || state.unlocked.includes(s)).map((s) => row(state, s, path)),
      openErrorTags: state.openErrorTags,
      zeroHintStreak: state.zeroHintStreak,
      bestZeroHintStreak: state.bestZeroHintStreak,
      decayAlerts: decayAlerts(state, now),
    },
    composite: state ? compositeIndex(state) : null,
    attempts: attempts ?? [],
    assignments: (assignments?.assignments ?? []).map((r) => ({
      id: r.assignment.id,
      title: r.assignment.title,
      level: r.assignment.level,
      skills: r.assignment.skills,
      createdAt: r.assignment.createdAt,
      itemCount: r.assignment.items.length,
      submissions: r.submissions.map(publicSubmission),
    })),
  };
}
