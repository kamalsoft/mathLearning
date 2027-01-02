"use client";

import { useId } from "react";
import { AGE_BANDS, AGE_BAND_LABEL, countdownText, GOAL_MAX, MINUTES_MAX, MINUTES_MIN, STUDY_LEVELS, STUDY_LEVEL_LABEL, timezoneOptions, type ProfileFormValues } from "@/lib/profileForm";
import { Field } from "./Field";

// Profile fields shared by sign-up and settings. Field keys match the server's `fields` map.
export default function ProfileFields({ values, errors, onChange, disabled }: {
  values: ProfileFormValues;
  errors: Record<string, string>;
  onChange: (patch: Partial<ProfileFormValues>) => void;
  disabled?: boolean;
}) {
  const uid = useId();
  const goalId = `${uid}-goal`;
  const select = "field w-full";
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:gap-4">
      <Field id={`${uid}-age`} label="Age band" error={errors["profile.ageBand"]}>
        {(a) => (
          <select {...a} className={select} value={values.ageBand} disabled={disabled} onChange={(e) => onChange({ ageBand: e.target.value })}>
            <option value="">Choose…</option>
            {AGE_BANDS.map((b) => <option key={b} value={b}>{AGE_BAND_LABEL[b]}</option>)}
          </select>
        )}
      </Field>
      <div className="col-span-2 sm:col-span-1">      <Field id={`${uid}-study`} label="Study level" error={errors["profile.studyLevel"]}>
        {(a) => (
          <select {...a} className={select} value={values.studyLevel} disabled={disabled} onChange={(e) => onChange({ studyLevel: e.target.value })}>
            <option value="">Choose…</option>
            {STUDY_LEVELS.map((s) => <option key={s} value={s}>{STUDY_LEVEL_LABEL[s]}</option>)}
          </select>
        )}
      </Field></div>
      <div className="col-span-2">
        <Field id={goalId} label="Goal (optional)" hint="What you want to be able to do with mental math, for example: check bills quickly, or prepare for exams."
          error={errors["profile.goal"]}>
          {(a) => (
            <textarea {...a} rows={3} className="field w-full" value={values.goal} disabled={disabled}
              aria-describedby={[a["aria-describedby"], `${goalId}-count`].filter(Boolean).join(" ")}
              onChange={(e) => onChange({ goal: e.target.value })} />
          )}
        </Field>
        <p id={`${goalId}-count`} className={`mt-1 text-xs ${values.goal.length > GOAL_MAX ? "text-rose-300" : "text-slate-400"}`}>
          {countdownText(values.goal.length, GOAL_MAX)}
        </p>
      </div>
      <Field id={`${uid}-minutes`} label="Daily minutes" hint={`A whole number from ${MINUTES_MIN} to ${MINUTES_MAX}.`} error={errors["profile.dailyMinutes"]}>
        {(a) => (
          <input {...a} type="number" inputMode="numeric" min={MINUTES_MIN} max={MINUTES_MAX} step={1} className="field w-full"
            value={values.dailyMinutes} disabled={disabled} onChange={(e) => onChange({ dailyMinutes: e.target.value })} />
        )}
      </Field>
      <Field id={`${uid}-tz`} label="Time zone" error={errors["profile.timezone"]}>
        {(a) => (
          <select {...a} className={select} value={values.timezone} disabled={disabled} onChange={(e) => onChange({ timezone: e.target.value })}>
            {timezoneOptions(values.timezone).map((z) => <option key={z} value={z}>{z}</option>)}
          </select>
        )}
      </Field>
    </div>
  );
}
