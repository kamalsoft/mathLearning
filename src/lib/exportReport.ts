import type { LearnerState } from "@/core/types";
import type { AttemptSummary } from "./reportScoring";
import { compositeIndex } from "./reportScoring";
import { SKILL_LABEL, SKILL_ORDER, isMastered, rollingAccuracy } from "./skills";
import { decayAlerts, weekOf } from "./state";

export function buildSnapshot(state: LearnerState, attempts: AttemptSummary[], now: Date) {
  const composite = compositeIndex(state);
  return {
    generatedAt: now.toISOString(),
    learner: state.userId,
    week: weekOf(state, now),
    composite,
    skills: SKILL_ORDER.filter((s) => state.unlocked.includes(s)).map((s) => ({
      skill: s,
      label: SKILL_LABEL[s],
      attempts: state.skills[s]?.attempts ?? 0,
      rollingAccuracy: rollingAccuracy(state.skills[s]),
      mastered: isMastered(state.skills[s]),
    })),
    errorCounts: state.openErrorTags,
    decayAlerts: decayAlerts(state, now),
    attempts,
  };
}

export function snapshotMarkdown(snap: ReturnType<typeof buildSnapshot>): string {
  const pct = (x: number | null) => (x === null ? "—" : `${Math.round(x * 100)}%`);
  const lines = [
    `# Mental Math Atelier — report`,
    ``,
    `Generated ${snap.generatedAt} · week ${snap.week} · learner ${snap.learner}`,
    ``,
    `## Composite mastery index: ${snap.composite.score}/100`,
    `| Part | Weight | Score |`,
    `| --- | --- | --- |`,
    `| Accuracy | 40% | ${pct(snap.composite.parts.accuracy)} |`,
    `| Speed percentile | 25% | ${pct(snap.composite.parts.speed)} |`,
    `| mod-9 discipline | 20% | ${pct(snap.composite.parts.mod9)} |`,
    `| Zero-hint streak | 15% | ${pct(snap.composite.parts.streak)} |`,
    ``,
    `## Skills`,
    `| Skill | Attempts | Rolling accuracy | Mastered |`,
    `| --- | --- | --- | --- |`,
    ...snap.skills.map((s) => `| ${s.label} | ${s.attempts} | ${pct(s.rollingAccuracy)} | ${s.mastered ? "yes" : "no"} |`),
    ``,
    `## Error counts`,
    ...(Object.keys(snap.errorCounts).length
      ? Object.entries(snap.errorCounts).map(([t, n]) => `- ${t}: ${n}`)
      : ["- none"]),
    ``,
    `## Decay alerts`,
    ...(snap.decayAlerts.length ? snap.decayAlerts.map((d) => `- ${SKILL_LABEL[d.skill]}: ${d.reason}`) : ["- none"]),
    ``,
    `## Quiz attempts`,
    `| When | Items | Accuracy | Median s | Δ accuracy | Δ median s | Resolved tags |`,
    `| --- | --- | --- | --- | --- | --- | --- |`,
    ...(snap.attempts.length
      ? snap.attempts.map((a) => `| ${a.at} | ${a.items} | ${pct(a.accuracy)} | ${a.medianSec} | ${a.deltaAccuracy ?? "—"} | ${a.deltaMedianSec ?? "—"} | ${a.resolvedErrorTags.join(", ") || "—"} |`)
      : ["| — | — | — | — | — | — | — |"]),
    ``,
  ];
  return lines.join("\n");
}
