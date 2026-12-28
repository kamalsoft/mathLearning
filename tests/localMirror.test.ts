// Pure tests: the browser mirror is tied to one user and never pushes an unlock the server did not grant.
import { describe, expect, it } from "vitest";
import { initialState } from "@/lib/state";
import { loadMirror, saveMirror, LS_KEY } from "@/lib/localStorageAdapter";
import { pickNewerState } from "@/components/StudioProvider";

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const base = (at: string, patch: Partial<ReturnType<typeof initialState>> = {}) => ({ ...initialState(new Date(at)), ...patch });

describe("local mirror", () => {
  it("a mirror saved for a different user is ignored", () => {
    const store = memory();
    saveMirror(base("2026-12-28T11:00:00.000Z"), "usr_a", store);
    expect(loadMirror("usr_b", store)).toBeNull();
    expect(loadMirror("usr_a", store)).not.toBeNull();
  });

  it("an old-shape copy without an owner is treated as absent", () => {
    const store = memory();
    store.setItem(LS_KEY, JSON.stringify(base("2026-12-28T11:00:00.000Z")));
    expect(loadMirror("usr_a", store)).toBeNull();
  });

  it("a mirror with an unearned unlock is not pushed: the server copy wins", () => {
    const server = base("2026-12-28T10:00:00.000Z", { unlocked: ["x2"] });
    const mirror = base("2026-12-28T11:00:00.000Z", { unlocked: ["x2", "x11"], zeroHintStreak: 9 });
    expect(pickNewerState(server, mirror)).toBe(server);
  });

  it("a signed-in same-user newer mirror that adds no unlocks still wins", () => {
    const store = memory();
    saveMirror(base("2026-12-28T11:00:00.000Z", { unlocked: ["x2"], zeroHintStreak: 4 }), "usr_a", store);
    const server = base("2026-12-28T10:00:00.000Z", { unlocked: ["x2"], zeroHintStreak: 1 });
    expect(pickNewerState(server, loadMirror("usr_a", store)).zeroHintStreak).toBe(4);
  });
});
