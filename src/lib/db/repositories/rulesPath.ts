// Global admin config: level rules (one row per stage) and the learning path (one row per skill, ordered by stage and position).
import type { RulesConfig, StageRules } from "../../rules";
import type { PathConfig, PathStageKey } from "../../path";
import { PATH_STAGES } from "../../path";
import type { SkillId } from "../../skills";
import type { Db } from "../connection";

export function getRules(db: Db): RulesConfig | null {
  const rows = db.prepare(`SELECT stage, mastery_threshold, mastery_window, min_attempts_per_skill, mod_nine_min_percent, max_open_error_tags
    FROM rules ORDER BY stage`).all() as {
      stage: number; mastery_threshold: number; mastery_window: number; min_attempts_per_skill: number; mod_nine_min_percent: number; max_open_error_tags: number;
    }[];
  if (rows.length !== 5) return null;
  const stages = rows.map((r): StageRules => ({
    stage: r.stage as StageRules["stage"], masteryThreshold: r.mastery_threshold, masteryWindow: r.mastery_window,
    minAttemptsPerSkill: r.min_attempts_per_skill, modNineMinPercent: r.mod_nine_min_percent, maxOpenErrorTagsPerStage: r.max_open_error_tags,
  }));
  return { schemaVersion: 1, stages: stages as RulesConfig["stages"] };
}

// The caller validates the whole object first (validateRules). Writes all five stages in one transaction.
export function saveRules(db: Db, rules: RulesConfig, actorId: string | null, now: string): void {
  db.transaction(() => {
    const up = db.prepare(`INSERT INTO rules (stage, mastery_threshold, mastery_window, min_attempts_per_skill, mod_nine_min_percent, max_open_error_tags, updated_at, updated_by)
      VALUES (@stage, @mt, @mw, @ma, @mn, @mo, @now, @by)
      ON CONFLICT(stage) DO UPDATE SET mastery_threshold = excluded.mastery_threshold, mastery_window = excluded.mastery_window,
        min_attempts_per_skill = excluded.min_attempts_per_skill, mod_nine_min_percent = excluded.mod_nine_min_percent,
        max_open_error_tags = excluded.max_open_error_tags, updated_at = excluded.updated_at, updated_by = excluded.updated_by`);
    for (const s of rules.stages) {
      up.run({ stage: s.stage, mt: s.masteryThreshold, mw: s.masteryWindow, ma: s.minAttemptsPerSkill, mn: s.modNineMinPercent, mo: s.maxOpenErrorTagsPerStage, now, by: actorId });
    }
  })();
}

// Null when the table has no rows for the path. The caller then uses DEFAULT_PATH.
export function getPath(db: Db): PathConfig | null {
  const rows = db.prepare("SELECT stage, skill_id FROM learning_path ORDER BY stage, position").all() as { stage: number; skill_id: SkillId }[];
  if (rows.length === 0) return null;
  const stages = Object.fromEntries(PATH_STAGES.map((k) => [k, [] as SkillId[]])) as Record<PathStageKey, SkillId[]>;
  for (const r of rows) stages[String(r.stage) as PathStageKey].push(r.skill_id);
  return { schemaVersion: 1, stages };
}

// The caller validates the path first (validatePath); skill_id is UNIQUE, so a skill sits in one stage (decision D3).
export function savePath(db: Db, path: PathConfig): void {
  db.transaction(() => {
    db.prepare("DELETE FROM learning_path").run();
    const ins = db.prepare("INSERT INTO learning_path (stage, position, skill_id) VALUES (?, ?, ?)");
    for (const k of PATH_STAGES) path.stages[k].forEach((skill, position) => ins.run(Number(k), position, skill));
  })();
}
