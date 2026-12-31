"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { DEFAULT_RULES, type RulesConfig, type StageRules } from "@/lib/rules";
import { Field } from "@/components/auth/Field";
import { requestJson } from "@/lib/adminView";
import PageHeader from "./ui/PageHeader";
import LoadingState from "./ui/LoadingState";
import Toast from "./ui/Toast";
import SubmitButton from "@/components/ui/SubmitButton";

type NumericKey = "masteryThreshold" | "masteryWindow" | "minAttemptsPerSkill" | "modNineMinPercent" | "maxOpenErrorTagsPerStage";
const FIELDS: { key: NumericKey; label: string; min: number; max: number; step: number; help: string }[] = [
  { key: "masteryThreshold", label: "Mastery threshold", min: 0.5, max: 1, step: 0.01, help: "Share of recent drills that must be correct (0.5 to 1)." },
  { key: "masteryWindow", label: "Mastery window (drills)", min: 5, max: 50, step: 1, help: "How many recent drills the accuracy is measured over." },
  { key: "minAttemptsPerSkill", label: "Minimum attempts per skill", min: 1, max: 200, step: 1, help: "Lifetime drills a skill needs before it can pass." },
  { key: "modNineMinPercent", label: "Mod 9 check rate (%)", min: 0, max: 100, step: 1, help: "Share of drills that must use the mod 9 check (stage 2 and up)." },
  { key: "maxOpenErrorTagsPerStage", label: "Max open errors per stage", min: 0, max: 50, step: 1, help: "Open error tags allowed in a stage. 50 means no limit." },
];

// Level rules per stage. The server validates the whole object and returns field errors keyed like stages[2].masteryWindow.
export default function RulesView() {
  const uid = useId();
  const [draft, setDraft] = useState<RulesConfig | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const dismiss = () => setMessage(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void requestJson<RulesConfig>("/api/rules").then((r) => (r.ok ? setDraft(r.data) : setLoadError(r.error)));
  }, []);

  if (loadError) return <p role="alert" className="rounded-xl bg-rose-500/10 p-4 text-sm text-rose-200 ring-1 ring-rose-400/30">{loadError}</p>;
  if (!draft) return <LoadingState label="Loading rules…" />;

  const setField = (i: number, key: NumericKey, value: number) => {
    setDraft((d) => d && { ...d, stages: d.stages.map((s, j) => (j === i ? { ...s, [key]: value } : s)) as RulesConfig["stages"] });
    setErrors((e) => { const next = { ...e }; delete next[`stages[${i}].${key}`]; return next; });
  };

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    const r = await requestJson<RulesConfig>("/api/rules", { method: "PUT", body: JSON.stringify(draft) });
    setBusy(false);
    if (r.ok) { setErrors({}); setMessage({ tone: "ok", text: "Rules saved. They apply to the next answer each learner gives." }); return; }
    setErrors(r.fields ?? {});
    setMessage({ tone: "error", text: r.fields ? "Some rules are out of range. Fix the highlighted fields." : r.error });
  }

  return (
    <form onSubmit={save} noValidate className="space-y-6">
      <PageHeader title="Level rules" description="Set how strictly each stage is graded before the next one opens."
        actions={<SubmitButton busy={busy} label="Save rules" busyLabel="Saving…" className="min-h-10 px-5" />} />
      <div className="rounded-xl bg-amber-500/10 p-4 text-sm text-amber-100 ring-1 ring-amber-400/30">
        <p>Tightening these rules can lock learners on earlier skills. A higher threshold, a longer window or more attempts means learners need more drills before the next stage opens.</p>
      </div>
      {DEFAULT_RULES.stages.map((def: StageRules, i) => (
        <fieldset key={def.stage} className="space-y-4 rounded-xl bg-[#131a26] p-5 ring-1 ring-white/10">
          <legend className="px-1 font-semibold text-slate-100">Stage {def.stage}</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            {FIELDS.map((f) => {
              const id = `${uid}-${i}-${f.key}`;
              const err = errors[`stages[${i}].${f.key}`];
              return (
                <Field key={f.key} id={id} label={f.label} hint={`${f.help} Default: ${def[f.key]}.`} error={err}>
                  {(a) => (
                    <input {...a} type="number" className="field w-full" min={f.min} max={f.max} step={f.step}
                      value={draft.stages[i][f.key]} disabled={busy}
                      onChange={(e) => setField(i, f.key, e.target.valueAsNumber)} />
                  )}
                </Field>
              );
            })}
          </div>
        </fieldset>
      ))}
      <Toast message={message?.text ?? null} tone={message?.tone ?? "ok"} onDismiss={dismiss} />
    </form>
  );
}
