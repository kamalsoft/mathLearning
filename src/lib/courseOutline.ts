// Course outline rows for the Learn page. Pure: statuses and the lesson sequence come from learnOrder.ts, so no gate logic is repeated here.
import type { ModuleStatus } from "./learnOrder";

export interface OutlineLesson { index: number; title: string; current: boolean; status: "Current" | "Open" | "Locked"; reason: string | null; action: { moduleId: string; sectionIndex: number } | null }
export interface OutlineRow {
  id: string; number: number; title: string; statusText: ModuleStatus["statusText"]; status: ModuleStatus["status"]; reason: string | null;
  // Set only for an open module: moves to its first lesson. Locked modules never carry an action.
  action: { moduleId: string; sectionIndex: number } | null;
  // Lessons are listed only under the module being viewed.
  lessons: OutlineLesson[];
}
export interface OutlineModule { id: string; title: string; sections: { title: string }[] }

// sequence: the reachable lessons from lessonSequence(); a lesson outside it is Locked and has no action.
export function courseOutlineRows(input: {
  modules: readonly OutlineModule[]; statuses: readonly ModuleStatus[]; sequence: readonly (readonly [string, number])[];
  viewedId: string; viewedSection: number;
}): OutlineRow[] {
  const reachable = (id: string, s: number) => input.sequence.some(([m, k]) => m === id && k === s);
  return input.modules.map((mod) => {
    const st = input.statuses.find((x) => x.id === mod.id);
    const number = st?.number ?? 0;
    const status = st?.status ?? "open";
    const statusText = st?.statusText ?? "Open";
    const reason = status === "locked" ? st?.reason ?? null : null;
    const openFirst = status !== "locked" && reachable(mod.id, 0);
    const viewed = mod.id === input.viewedId;
    const lessons: OutlineLesson[] = viewed ? mod.sections.map((s, index) => {
      const current = index === input.viewedSection;
      const ok = reachable(mod.id, index);
      return {
        index, title: s.title, current,
        status: current ? "Current" : ok ? "Open" : "Locked",
        reason: ok || current ? null : reason ?? "Not open yet",
        action: !current && ok ? { moduleId: mod.id, sectionIndex: index } : null,
      };
    }) : [];
    return {
      id: mod.id, number, title: mod.title, statusText, status, reason,
      action: openFirst ? { moduleId: mod.id, sectionIndex: 0 } : null,
      lessons,
    };
  });
}
