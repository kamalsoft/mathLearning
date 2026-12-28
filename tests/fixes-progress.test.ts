import { describe, expect, it } from "vitest";
import { reduceProgress } from "@/lib/progress";
import { initialState, activeSkillFor, stuckSkills, STUCK_ATTEMPTS } from "@/lib/state";
import { selectNext } from "@/lib/session";
import { compositeIndex, summarizeAttempt, type QuizItemResult } from "@/lib/reportScoring";
import { gradeAnswer } from "@/lib/grading";
import { generateSpec, mulberry32 } from "@/lib/drillGen";
import { createKernel, type HookKernel } from "@/core/hookKernel";
import { createStudioKernel, generateValidated, submitAnswer } from "@/core/studio";
import { LEITNER_DAYS, MASTERY_WINDOW, type SkillProgress } from "@/lib/skills";
import type { AnswerInput, DrillSpec, LearnerState } from "@/core/types";
import { LATENCY_KEEP } from "@/lib/state";

const NOW = new Date("2026-12-28T10:00:00.000Z");
const DAY = 86400000;
const kernel = createStudioKernel();

const x2Spec: DrillSpec = { kind: "mul1", skill: "x2", a: 13579 };
const input = (correct: boolean, extra: Partial<AnswerInput> = {}): AnswerInput => ({
  spec: x2Spec,
  submitted: correct ? "27158" : "1",
  hintsUsed: 0, latencyMs: 4000, mod9Confirmed: false, ...extra,
});
const run = (state: LearnerState, inp: AnswerInput, now = NOW) => submitAnswer(kernel, state, inp, now).state;

// Builds a skill progress record with the given rolling results and totals.
function prog(over: Partial<SkillProgress> & { last20?: boolean[] }): SkillProgress {
  const last20 = over.last20 ?? [];
  return {
    attempts: last20.length, correct: last20.filter(Boolean).length, last20,
    box: 1, dueAt: null, lastPracticedAt: NOW.toISOString(), mod9Checks: 0, ...over,
  };
}

// Fix 1: Leitner interval must come from the box the answer was given in, before the box moves up.
describe("fix 1 — Leitner interval uses the current box", () => {
  it("a first correct answer (box 1) is due in LEITNER_DAYS[0] = 1 day", () => {
    const s = run(initialState(NOW), input(true));
    expect(s.skills.x2?.box).toBe(2);
    expect(Date.parse(s.skills.x2!.dueAt!) - NOW.getTime()).toBe(LEITNER_DAYS[0] * DAY);
  });

  it("a correct answer in box 2 is due in LEITNER_DAYS[1] = 2 days and moves to box 3", () => {
    let s = run(initialState(NOW), input(true));
    s = run(s, input(true));
    expect(s.skills.x2?.box).toBe(3);
    expect(Date.parse(s.skills.x2!.dueAt!) - NOW.getTime()).toBe(LEITNER_DAYS[1] * DAY);
  });

  it("box 5 stays at 5 and uses the 16-day interval", () => {
    const base: LearnerState = { ...initialState(NOW), skills: { x2: prog({ box: 5, attempts: 3, correct: 3, last20: [true, true, true] }) } };
    const out = run(base, input(true));
    expect(out.skills.x2?.box).toBe(5);
    expect(Date.parse(out.skills.x2!.dueAt!) - NOW.getTime()).toBe(LEITNER_DAYS[4] * DAY);
  });

  it("a wrong answer still drops to box 1 and is due now", () => {
    const out = run(initialState(NOW), input(false));
    expect(out.skills.x2?.box).toBe(1);
    expect(out.skills.x2?.dueAt).toBe(NOW.toISOString());
  });
});

// Fix 2: a correct answer clears one open error of the tags that map to its skill, never below 0.
describe("fix 2 — correct answers decrement mapped open error tags", () => {
  it("x2 is mapped from neighbor_misalignment, so a correct x2 reduces that tag only", () => {
    const base: LearnerState = { ...initialState(NOW), openErrorTags: { neighbor_misalignment: 2, missed_odd_plus_5: 1 } };
    const out = run(base, input(true));
    expect(out.openErrorTags.neighbor_misalignment).toBe(1);
    expect(out.openErrorTags.missed_odd_plus_5).toBe(1);
  });

  it("never goes below 0", () => {
    const base: LearnerState = { ...initialState(NOW), openErrorTags: { neighbor_misalignment: 0 } };
    const out = run(base, input(true));
    expect(out.openErrorTags.neighbor_misalignment).toBe(0);
  });

  it("a wrong answer does not decrement anything and still adds its own tag", () => {
    const base: LearnerState = { ...initialState(NOW), openErrorTags: { neighbor_misalignment: 2 } };
    const out = run(base, input(false));
    expect(out.openErrorTags.neighbor_misalignment).toBe(2);
    expect(out.openErrorTags.wrong_rule_formula).toBe(1);
  });
});

// Fix 3: an empty submission is not an error.
describe("fix 3 — empty submission", () => {
  it("grades as wrong with errorTag null", () => {
    expect(gradeAnswer(x2Spec, "")).toEqual({ correct: false, expected: "27158", errorTag: null });
    expect(gradeAnswer(x2Spec, "   ").errorTag).toBeNull();
  });

  it("does not increase openErrorTags in the reducer", () => {
    const out = run(initialState(NOW), input(false, { submitted: "" }));
    expect(out.openErrorTags).toEqual({});
    expect(out.skills.x2?.attempts).toBe(1);
  });
});

// Fix 4: speed = mid-rank percentile of the latest median (last 10) within the last-50 history.
describe("fix 4 — speed component is a percentile rank", () => {
  const withLatencies = (ms: number[]): LearnerState => ({
    ...initialState(NOW),
    recentLatencyMs: ms,
    skills: { x2: prog({ attempts: 20, correct: 20, last20: Array(20).fill(true) }) },
  });

  it("equal latencies give speed 0.5 (not 0)", () => {
    expect(compositeIndex(withLatencies(Array(20).fill(4000))).parts.speed).toBe(0.5);
  });

  it("a learner whose latest median is faster than their history scores higher", () => {
    const history = [...Array(40).fill(5000), ...Array(10).fill(1000)];
    expect(compositeIndex(withLatencies(history)).parts.speed).toBeCloseTo(0.9);
  });

  it("a learner whose latest median is slower than their history scores lower", () => {
    const history = [...Array(40).fill(1000), ...Array(10).fill(5000)];
    expect(compositeIndex(withLatencies(history)).parts.speed).toBeCloseTo(0.1);
  });

  it("the speed component is never 0 when the learner has at least 5 drills", () => {
    expect(compositeIndex(withLatencies([1000, 1000, 1000, 1000, 1000])).parts.speed).toBe(0.5);
  });
});

// Fix 5: mod-9 discipline ignores skills whose spec kinds never carry the panel.
describe("fix 5 — mod-9 discipline excludes kinds without the panel", () => {
  it("mod9, div_1digit and complement attempts are removed from numerator and denominator", () => {
    const s: LearnerState = {
      ...initialState(NOW),
      skills: {
        eleven_add: prog({ attempts: 10, correct: 10, mod9Checks: 10, last20: Array(10).fill(true) }),
        mod9: prog({ attempts: 10, correct: 10, mod9Checks: 0, last20: Array(10).fill(true) }),
        div_1digit: prog({ attempts: 10, correct: 10, mod9Checks: 0, last20: Array(10).fill(true) }),
        complement: prog({ attempts: 10, correct: 10, mod9Checks: 0, last20: Array(10).fill(true) }),
      },
    };
    expect(compositeIndex(s).parts.mod9).toBe(1);
  });

  it("eligible stage 2+ skills still set the ratio", () => {
    const s: LearnerState = {
      ...initialState(NOW),
      skills: {
        eleven_add: prog({ attempts: 10, correct: 10, mod9Checks: 5, last20: Array(10).fill(true) }),
        ut_2x2: prog({ attempts: 10, correct: 10, mod9Checks: 0, last20: Array(10).fill(true) }),
        mod9: prog({ attempts: 10, correct: 10, mod9Checks: 0, last20: Array(10).fill(true) }),
      },
    };
    expect(compositeIndex(s).parts.mod9).toBe(0.25);
  });
});

// Fix 6: even-length medians average the two middle values.
describe("fix 6 — even-length median", () => {
  const item = (latencyMs: number): QuizItemResult =>
    ({ skill: "x2", correct: true, latencyMs, errorTag: null, expected: "1", submitted: "1" });

  it("summarizeAttempt averages the two middle latencies", () => {
    expect(summarizeAttempt([item(6000), item(8000)], null, NOW.toISOString(), "a").medianSec).toBe(7);
    expect(summarizeAttempt([item(1000), item(2000), item(3000), item(4000)], null, NOW.toISOString(), "b").medianSec).toBe(2.5);
  });

  it("speed uses the average of the two middle values of the last 10", () => {
    // last 10 sorted: 1000 ×5, 2000, 3000 ×4 → median 1500; 5 of 10 are slower
    const ms = [1000, 1000, 1000, 1000, 1000, 2000, 3000, 3000, 3000, 3000];
    const s: LearnerState = {
      ...initialState(NOW), recentLatencyMs: ms,
      skills: { x2: prog({ attempts: 20, correct: 20, last20: Array(20).fill(true) }) },
    };
    expect(compositeIndex(s).parts.speed).toBe(0.5);
  });
});

// Fix 8: with nothing requeued or due, the chosen active skill is used when it is usable.
describe("fix 8 — next-skill selection honours state.activeSkill", () => {
  it("uses activeSkill when it is unlocked and not mastered", () => {
    const s: LearnerState = { ...initialState(NOW), unlocked: ["x2", "x11"], activeSkill: "x11" };
    expect(selectNext(s, NOW, mulberry32(7)).skill).toBe("x11");
  });

  it("falls back to activeSkillFor when activeSkill is not unlocked", () => {
    const s: LearnerState = { ...initialState(NOW), unlocked: ["x2", "x11"], activeSkill: "x5" };
    expect(selectNext(s, NOW, mulberry32(7)).skill).toBe(activeSkillFor(s));
    expect(selectNext(s, NOW, mulberry32(7)).skill).toBe("x2");
  });

  it("falls back to activeSkillFor when activeSkill is already mastered", () => {
    const mastered = prog({ attempts: 20, correct: 20, last20: Array(MASTERY_WINDOW).fill(true) });
    const s: LearnerState = {
      ...initialState(NOW), unlocked: ["x2", "x11"], activeSkill: "x2", skills: { x2: mastered },
    };
    expect(selectNext(s, NOW, mulberry32(7)).skill).toBe("x11");
  });
});

// Fix 9: stuck gate helper. Reports only; unlocks nothing.
describe("fix 9 — stuckSkills helper", () => {
  it("lists unlocked, not-mastered skills with at least 40 attempts", () => {
    expect(STUCK_ATTEMPTS).toBe(40);
    const learning = prog({ attempts: 40, correct: 20, last20: Array(20).fill(false) });
    const s: LearnerState = {
      ...initialState(NOW), unlocked: ["x2", "x11", "x5", "x6"],
      skills: {
        x2: prog({ attempts: 39, correct: 10, last20: Array(20).fill(false) }),
        x11: learning,
        x5: prog({ attempts: 60, correct: 20, last20: Array(20).fill(true) }), // mastered
      },
    };
    const before = JSON.stringify(s.unlocked);
    expect(stuckSkills(s)).toEqual(["x11"]);
    expect(JSON.stringify(s.unlocked)).toBe(before);
  });

  it("does not list locked skills with many attempts", () => {
    const s: LearnerState = {
      ...initialState(NOW),
      skills: { x5: prog({ attempts: 50, correct: 10, last20: Array(20).fill(false) }) },
    };
    expect(stuckSkills(s)).toEqual([]);
  });
});

// Fix 10: generated specs pass through the kernel's onDrillGenerate waterfall.
describe("fix 10 — generateValidated routes through onDrillGenerate", () => {
  it("returns the same spec as generateSpec and runs the onDrillGenerate hook once", () => {
    const seen: DrillSpec[] = [];
    const spy: HookKernel = createKernel([{
      name: "spy",
      apply(k) { k.tap("onDrillGenerate", "spy", (s) => { seen.push(s); return s; }); },
    }]);
    const expected = generateSpec("x9", mulberry32(11));
    const got = generateValidated("x9", mulberry32(11), spy);
    expect(got).toEqual(expected);
    expect(seen).toEqual([expected]);
  });

  it("uses the studio kernel's validation (a plugin can change the spec)", () => {
    const changer: HookKernel = createKernel([{
      name: "changer",
      apply(k) { k.tap("onDrillGenerate", "changer", (s) => (s.kind === "mul1" ? { ...s, a: 12345 } : s)); },
    }]);
    expect(generateValidated("x2", mulberry32(1), changer)).toMatchObject({ kind: "mul1", a: 12345 });
    expect(generateValidated("x2", mulberry32(1), kernel)).toMatchObject({ kind: "mul1" });
  });
});

describe("LATENCY_KEEP sanity", () => {
  it("is 50, the speed history length", () => {
    expect(LATENCY_KEEP).toBe(50);
  });
});
