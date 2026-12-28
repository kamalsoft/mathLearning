"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createStudioKernel, submitAnswer, type SubmitResult } from "@/core/studio";
import type { AnswerInput, LearnerState } from "@/core/types";
import type { HookKernel } from "@/core/hookKernel";
import { initialState } from "@/lib/state";
import { loadMirror, saveMirror } from "@/lib/localStorageAdapter";
import type { RulesConfig } from "@/lib/rules";
import type { PathConfig } from "@/lib/path";

// "saving" is set while a save is in flight; "offline" means the browser copy holds the change and the server was not reached.
export type Status = "loading" | "saving" | "saved" | "offline" | "error";

// Keeps whichever copy was updated last; the browser mirror wins when it holds unsynced progress.
export function pickNewerState(server: LearnerState, mirror: LearnerState | null): LearnerState {
  if (!mirror) return server;
  return Date.parse(mirror.updatedAt) > Date.parse(server.updatedAt) ? mirror : server;
}

interface StudioCtx {
  state: LearnerState | null;
  status: Status;
  message: string | null;         // raw detail (server or network text), shown under "Details" in the header
  kernel: HookKernel;
  path: PathConfig | undefined;   // admin learning path (undefined until loaded = default order)
  rules: RulesConfig | undefined; // admin level rules (undefined until loaded = defaults)
  answer: (input: AnswerInput) => SubmitResult | null;
  setActiveSkill: (skill: LearnerState["activeSkill"]) => void;
}

const Ctx = createContext<StudioCtx | null>(null);

export function StudioProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<LearnerState | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [message, setMessage] = useState<string | null>(null);
  const kernel = useMemo(() => createStudioKernel(), []);
  const latest = useRef<LearnerState | null>(null);
  const rulesRef = useRef<RulesConfig | undefined>(undefined);
  const [rules, setRules] = useState<RulesConfig | undefined>(undefined);
  const [path, setPath] = useState<PathConfig | undefined>(undefined);
  const pathRef = useRef<PathConfig | undefined>(undefined);

  // Level rules from the server; the reducer falls back to defaults until they arrive.
  useEffect(() => {
    fetch("/api/rules").then((r) => (r.ok ? r.json() : null)).then((j: RulesConfig | null) => { if (j) { rulesRef.current = j; setRules(j); } }).catch(() => undefined);
  }, []);

  // Learning path once per session, so the reducer unlocks in the same order as the server gate.
  useEffect(() => {
    fetch("/api/path").then((r) => (r.ok ? r.json() : null)).then((j: PathConfig | null) => { if (j) { pathRef.current = j; setPath(j); } }).catch(() => undefined);
  }, []);

  const persist = useCallback(async (next: LearnerState) => {
    saveMirror(next);
    setStatus("saving");
    try {
      const res = await fetch("/api/state", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(next) });
      if (res.status === 401) {
        setStatus("offline");
        setMessage("Sign in to save progress");
        return;
      }
      if (res.status === 409) {
        // Server already holds a newer snapshot; a late save must not roll it back.
        setStatus("offline");
        setMessage("A newer save reached the server first. Reload to sync.");
        return;
      }
      if (!res.ok) throw new Error((await res.json()).error ?? `HTTP ${res.status}`);
      setStatus("saved");
      setMessage(null);
    } catch (err) {
      // fetch() rejects with a TypeError only when the server cannot be reached; anything else is a server-side refusal.
      setStatus(err instanceof TypeError ? "offline" : "error");
      setMessage(err instanceof Error ? err.message : "server unreachable");
    }
  }, []);

  const commit = useCallback((next: LearnerState) => {
    latest.current = next;
    setState(next);
    void persist(next);
  }, [persist]);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/state");
        if (res.status === 401) {
          const mirror = loadMirror() ?? initialState(new Date());
          latest.current = mirror;
          setState(mirror);
          setStatus("offline");
          setMessage("Sign in to save progress");
          return;
        }
        if (res.status === 403) {
          // A demo visitor whose practice section is switched off: use the browser copy, read-only in effect.
          const mirror = loadMirror() ?? initialState(new Date());
          latest.current = mirror;
          setState(mirror);
          setStatus("offline");
          setMessage("Practice is available after you sign up to the app");
          return;
        }
        if (res.status === 404) {
          commit(loadMirror() ?? initialState(new Date()));
          return;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const server = (await res.json()) as LearnerState;
        const best = pickNewerState(server, loadMirror());
        latest.current = best;
        setState(best);
        saveMirror(best);
        if (best === server) setStatus("saved");
        else void persist(best); // browser held newer progress: push it up
      } catch (err) {
        const mirror = loadMirror() ?? initialState(new Date());
        latest.current = mirror;
        setState(mirror);
        setStatus("offline");
        setMessage(`Server unreachable, using browser copy: ${err instanceof Error ? err.message : "error"}`);
      }
    })();
  }, [commit, persist]);

  const answer = useCallback((input: AnswerInput): SubmitResult | null => {
    const current = latest.current;
    if (!current) return null;
    const result = submitAnswer(kernel, current, input, new Date(), rulesRef.current, pathRef.current);
    commit(result.state);
    void fetch("/api/report", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: "drill", entry: { skill: input.spec.skill, correct: result.grade.correct, errorTag: result.grade.errorTag, latencyMs: input.latencyMs, hintsUsed: input.hintsUsed } }),
    }).catch(() => undefined);
    return result;
  }, [commit, kernel]);

  const setActiveSkill = useCallback((skill: LearnerState["activeSkill"]) => {
    const current = latest.current;
    if (!current || !current.unlocked.includes(skill)) return;
    commit({ ...current, activeSkill: skill, updatedAt: new Date().toISOString() });
  }, [commit]);

  const value = useMemo<StudioCtx>(() => ({ state, status, message, kernel, path, rules, answer, setActiveSkill }), [state, status, message, kernel, path, rules, answer, setActiveSkill]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStudio(): StudioCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useStudio must be used inside StudioProvider");
  return v;
}
