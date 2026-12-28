import { describe, expect, it } from "vitest";
import { DEFAULT_PATH, validatePath } from "@/lib/path";
import { moveItem, moveToStage, parseGroup, unreadCount, validateMessageDraft } from "@/lib/adminView";

describe("learning path edits", () => {
  it("moves an item up or down and ignores moves past the ends", () => {
    expect(moveItem(["a", "b", "c"], 1, -1)).toEqual(["b", "a", "c"]);
    expect(moveItem(["a", "b", "c"], 1, 1)).toEqual(["a", "c", "b"]);
    expect(moveItem(["a", "b"], 0, -1)).toEqual(["a", "b"]);
    expect(moveItem(["a", "b"], 1, 1)).toEqual(["a", "b"]);
  });

  it("moves a skill to another stage and keeps the path valid", () => {
    const moved = moveToStage(DEFAULT_PATH, "x3", "2");
    expect(moved.stages["2"].at(-1)).toBe("x3");
    expect(moved.stages["1"]).not.toContain("x3");
    expect(validatePath(moved).ok).toBe(true);
  });

  it("does not change the source path object", () => {
    const before = JSON.stringify(DEFAULT_PATH);
    moveToStage(DEFAULT_PATH, "x3", "5");
    expect(JSON.stringify(DEFAULT_PATH)).toBe(before);
  });
});

describe("messages and inbox", () => {
  const ok = { title: "Hello", body: "Practice today", audience: "all" as const, group: "", userId: "" };

  it("accepts a valid all-learners draft", () => {
    expect(validateMessageDraft(ok)).toEqual({});
  });

  it("flags title and body limits and missing targets", () => {
    expect(validateMessageDraft({ ...ok, title: "  " }).title).toBeTruthy();
    expect(validateMessageDraft({ ...ok, title: "x".repeat(121) }).title).toMatch(/120/);
    expect(validateMessageDraft({ ...ok, body: "x".repeat(2001) }).body).toMatch(/2000/);
    expect(validateMessageDraft({ ...ok, audience: "group" }).group).toBeTruthy();
    expect(validateMessageDraft({ ...ok, audience: "user" }).userId).toBeTruthy();
  });

  it("counts unread messages", () => {
    expect(unreadCount([{ read: true }, { read: false }, { read: false }])).toBe(2);
    expect(unreadCount([])).toBe(0);
  });

  it("parses group input: trims, clears on empty, rejects over 40 characters", () => {
    expect(parseGroup("  Class A ")).toEqual({ ok: true, value: "Class A" });
    expect(parseGroup("   ")).toEqual({ ok: true, value: null });
    expect(parseGroup("g".repeat(41)).ok).toBe(false);
    expect(parseGroup("g".repeat(40))).toEqual({ ok: true, value: "g".repeat(40) });
  });
});
