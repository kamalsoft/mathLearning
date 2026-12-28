"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createStudioKernel, submitAnswer, type SubmitResult } from "@/core/studio";
import type { AnswerInput, LearnerState } from "@/core/types";
import type { HookKernel } from "@/core/hookKernel";
import { initialState } from "@/lib/state";
import { useAuth } from "@/components/auth/AuthProvider";
import { loadMirror, saveMirror } from "@/lib/localStorageAdapter";
import type { RulesConfig } from "@/lib/rules";
import type { PathConfig } from "@/lib/path";

// "saving" is set while a save is in flight; "offline" means the browser copy holds the change and the server was not reached;
// "refused" means the server refused a change (a Locked: 422). The browser copy is kept on screen and on this device; the server copy is not used.
export type Status = "loading" | "saving" | "saved" | "offline" | "error" | "refused";

// What a Locked: refusal means for the learner. Exact about what is and is not saved.
export function refusalNotice(raw: string): string {
  const reason = raw.replace(/^Locked:\s*/, "");
  return `Not saved on the server: ${reason}. Your other changes are still on screen and on this device, but the server does not have them yet. Reload the saved copy to discard them.`;
}

// Keeps whichever copy was updated last; the browser mirror wins when it holds unsynced progress.
export function pickNewerState(server: LearnerState, mirror: LearnerState | null): LearnerState {
  if (!mirror) return server;
  // A mirror that unlocks a skill the server has not unlocked was never accepted by the gate: keep the server copy, do not push it.
  if (mirror.unlocked.some((skill) => !server.unlocked.includes(skill))) return server;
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
  practiceLimit: string | null;   // demo visitors: the server's 429 text once the drill cap is reached
}

const Ctx = createContext<StudioCtx | null>(null);

export function StudioProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<LearnerState | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [message, setMessage] = useState<string | null>(null);
  const [practiceLimit, setPracticeLimit] = useState<string | null>(null);
  const kernel = useMemo(() => createStudioKernel(), []);
  const uid = useAuth().user?.id ?? "";
  const latest = useRef<LearnerState | null>(null);
  const rulesRef = useRef<RulesConfig | undefined>(undefined);
  const [rules, setRules] = useState<RulesConfig | undefined>(undefined);
  const [path, setPath] = useState<PathConfig | undefined>(undefined);
  const pathRef = useRef<PathConfig | undefined>(undefined);

  // Level rules from the server; the reducer falls back to defaults until they arrive.
  useEffect(() => {
    fetch("/api/rules").then((r) => (r.ok ? r.json() : null)).then((j: RulesConfig | null) => { if (j) { rulesRef.current = j; setRules(j); } }).catch(() => undefined);
  }, []);

  // The Foundations check and admin overrides change the learner's state on the server, so the Learn tab asks for a fresh copy.
  useEffect(() => {
    const reload = () => {
      fetch("/api/state").then((r) => (r.ok ? (r.json() as Promise<LearnerState>) : null)).then((j) => { if (j) { latest.current = j; setState(j); } }).catch(() => undefined);
    };
    window.addEventListener("studio:reload-state", reload);
    return () => window.removeEventListener("studio:reload-state", reload);
  }, []);

  // Learning path once per session, so the reducer unlocks in the same order as the server gate.
  useEffect(() => {
    fetch("/api/path").then((r) => (r.ok ? r.json() : null)).then((j: PathConfig | null) => { if (j) { pathRef.current = j; setPath(j); } }).catch(() => undefined);
  }, []);

  const persist = useCallback(async (next: LearnerState) => {
    saveMirror(next, uid);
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
      if (res.status === 422) {
        const raw = String((await res.json().catch(() => ({}))).error ?? "");
        if (raw.startsWith("Locked:")) {
          // The server refused this change only. Local work stays visible and on this device; nothing is replaced silently.
          setStatus("refused");
          setMessage(refusalNotice(raw));
          return;
        }
        throw new Error(raw || "HTTP 422");
      }
      if (!res.ok) throw new Error((await res.json()).error ?? `HTTP ${res.status}`);
      setStatus("saved");
      setMessage(null);
    } catch (err) {
      // fetch() rejects with a TypeError only when the server cannot be reached; anything else is a server-side refusal.
      setStatus(err instanceof TypeError ? "offline" : "error");
      setMessage(err instanceof Error ? err.message : "server unreachable");
    }
  }, [uid]);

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
          const mirror = loadMirror(uid) ?? initialState(new Date());
          latest.current = mirror;
          setState(mirror);
          setStatus("offline");
          setMessage("Sign in to save progress");
          return;
        }
        if (res.status === 403) {
          // A demo visitor whose practice section is switched off: use the browser copy, read-only in effect.
          const mirror = loadMirror(uid) ?? initialState(new Date());
          latest.current = mirror;
          setState(mirror);
          setStatus("offline");
          setMessage("Practice is available after you sign up to the app");
          return;
        }
        if (res.status === 404) {
          commit(loadMirror(uid) ?? initialState(new Date()));
          return;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const server = (await res.json()) as LearnerState;
        const best = pickNewerState(server, loadMirror(uid));
        latest.current = best;
        setState(best);
        saveMirror(best, uid);
        if (best === server) setStatus("saved");
        else void persist(best); // browser held newer progress: push it up
      } catch (err) {
        const mirror = loadMirror(uid) ?? initialState(new Date());
        latest.current = mirror;
        setState(mirror);
        setStatus("offline");
        setMessage(`Server unreachable, using browser copy: ${err instanceof Error ? err.message : "error"}`);
      }
    })();
  }, [commit, persist, uid]);

  const answer = useCallback((input: AnswerInput): SubmitResult | null => {
    const current = latest.current;
    if (!current) return null;
    const result = submitAnswer(kernel, current, input, new Date(), rulesRef.current, pathRef.current);
    commit(result.state);
    void fetch("/api/report", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: "drill", entry: { skill: input.spec.skill, correct: result.grade.correct, errorTag: result.grade.errorTag, latencyMs: input.latencyMs, hintsUsed: input.hintsUsed } }),
    }).then(async (r) => {
      if (r.status !== 429) return;
      const j = (await r.json().catch(() => null)) as { error?: string } | null;
      setPracticeLimit(j?.error ?? "Demo practice limit reached. Sign up to keep practising.");
    }).catch(() => undefined);
    return result;
  }, [commit, kernel]);

  const setActiveSkill = useCallback((skill: LearnerState["activeSkill"]) => {
    const current = latest.current;
    if (!current || !current.unlocked.includes(skill)) return;
    commit({ ...current, activeSkill: skill, updatedAt: new Date().toISOString() });
  }, [commit]);

  const value = useMemo<StudioCtx>(() => ({ state, status, message, kernel, path, rules, answer, setActiveSkill, practiceLimit }), [state, status, message, kernel, path, rules, answer, setActiveSkill, practiceLimit]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStudio(): StudioCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useStudio must be used inside StudioProvider");
  return v;
}
