import { stagePlugin } from "./stagePlugin";

// Stage 1: Tier 1–3 right-to-left neighbor rules (5-digit drills, 90% gate per rule).
export const stage1RulesPlugin = stagePlugin("Stage1RulesPlugin", ["mul1"]);
