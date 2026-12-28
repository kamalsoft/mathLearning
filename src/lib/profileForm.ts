// Client-side mirror of the rules in src/lib/auth/userStore.ts. Kept separate because userStore uses node:fs.
// The server stays authoritative: its 422 `fields` map overrides anything shown here.
export const AGE_BANDS = ["under-13", "13-17", "18-24", "25-44", "45+"] as const;
export const STUDY_LEVELS = ["school", "college", "professional", "self-taught", "other"] as const;
export const GOAL_MAX = 200;
export const NAME_MAX = 80;
export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 200;
export const MINUTES_MIN = 5;
export const MINUTES_MAX = 60;
export const DEFAULT_MINUTES = 10;

export const AGE_BAND_LABEL: Record<(typeof AGE_BANDS)[number], string> = {
  "under-13": "Under 13", "13-17": "13 to 17", "18-24": "18 to 24", "25-44": "25 to 44", "45+": "45 and over",
};
export const STUDY_LEVEL_LABEL: Record<(typeof STUDY_LEVELS)[number], string> = {
  school: "School", college: "College or university", professional: "Working professional", "self-taught": "Self-taught", other: "Other",
};

export interface ProfileFormValues {
  name: string;
  email: string;
  password: string;
  ageBand: string;
  studyLevel: string;
  goal: string;
  dailyMinutes: string; // kept as text while typing
  timezone: string;
  reminders: boolean;
}

export type FormFieldErrors = Record<string, string>;

export interface ProfileFormPayload {
  name: string;
  email: string;
  password: string;
  profile: {
    ageBand: string;
    studyLevel: string;
    goal: string;
    dailyMinutes: number;
    timezone: string;
    reminders: boolean;
  };
}

export function profileDefaults(timezone: string): ProfileFormValues {
  return {
    name: "", email: "", password: "", ageBand: "", studyLevel: "", goal: "",
    dailyMinutes: String(DEFAULT_MINUTES), timezone, reminders: false,
  };
}

// Pre-fills the settings form from the signed-in account.
export function valuesFromUser(user: { name: string; email: string; profile: { ageBand: string; studyLevel: string; goal: string; dailyMinutes: number; timezone: string; reminders: boolean } }): ProfileFormValues {
  return { ...user.profile, name: user.name, email: user.email, password: "", dailyMinutes: String(user.profile.dailyMinutes) };
}

export function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

// The browser's zone is always listed and selected first, even if the runtime lacks supportedValuesOf.
export function timezoneOptions(current: string): string[] {
  const all = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : ["UTC"];
  return all.includes(current) ? all : [current, ...all];
}

export function countdownText(length: number, max: number): string {
  const left = max - length;
  if (left < 0) return `${-left} over the ${max}-character limit`;
  return `${left} characters left`;
}

// scope "signup" checks email and password too; "settings" checks only what the settings form edits.
export function validateProfileForm(values: ProfileFormValues, scope: "signup" | "settings"): { ok: boolean; fields: FormFieldErrors; payload: ProfileFormPayload } {
  const fields: FormFieldErrors = {};
  const name = values.name.trim();
  const email = values.email.trim().toLowerCase();
  if (name.length < 1 || name.length > NAME_MAX) fields.name = `Enter your name (1 to ${NAME_MAX} characters).`;
  if (scope === "signup") {
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fields.email = "Enter a valid email address, for example name@example.com.";
    if (values.password.length < PASSWORD_MIN || values.password.length > PASSWORD_MAX) fields.password = `Password must be ${PASSWORD_MIN} to ${PASSWORD_MAX} characters.`;
  }
  if (!(AGE_BANDS as readonly string[]).includes(values.ageBand)) fields["profile.ageBand"] = "Choose an age band.";
  if (!(STUDY_LEVELS as readonly string[]).includes(values.studyLevel)) fields["profile.studyLevel"] = "Choose a study level.";
  if (values.goal.length > GOAL_MAX) fields["profile.goal"] = `Goal must be at most ${GOAL_MAX} characters.`;
  const minutes = Number(values.dailyMinutes);
  if (values.dailyMinutes.trim() === "" || !Number.isInteger(minutes) || minutes < MINUTES_MIN || minutes > MINUTES_MAX) {
    fields["profile.dailyMinutes"] = `Enter a whole number of minutes from ${MINUTES_MIN} to ${MINUTES_MAX}.`;
  }
  if (!isValidTimezone(values.timezone)) fields["profile.timezone"] = "Choose a time zone.";
  return {
    ok: Object.keys(fields).length === 0,
    fields,
    payload: {
      name, email, password: values.password,
      profile: { ageBand: values.ageBand, studyLevel: values.studyLevel, goal: values.goal, dailyMinutes: minutes, timezone: values.timezone, reminders: values.reminders },
    },
  };
}
