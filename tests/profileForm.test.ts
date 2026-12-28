import { describe, expect, it } from "vitest";
import { countdownText, profileDefaults, timezoneOptions, valuesFromUser, validateProfileForm, type ProfileFormValues } from "@/lib/profileForm";

const good: ProfileFormValues = {
  name: " Ada ", email: "Ada@Example.com ", password: "0123456789", ageBand: "18-24", studyLevel: "self-taught",
  goal: "Mental math", dailyMinutes: "10", timezone: "UTC", reminders: true,
};

describe("profileDefaults", () => {
  it("preselects the given zone, 10 minutes, and leaves choices empty", () => {
    const d = profileDefaults("Europe/Paris");
    expect(d.timezone).toBe("Europe/Paris");
    expect(d.dailyMinutes).toBe("10");
    expect(d.ageBand).toBe("");
    expect(d.reminders).toBe(false);
  });
});

describe("validateProfileForm", () => {
  it("accepts a complete sign-up and trims name and email", () => {
    const r = validateProfileForm(good, "signup");
    expect(r.ok).toBe(true);
    expect(r.payload.name).toBe("Ada");
    expect(r.payload.email).toBe("ada@example.com");
    expect(r.payload.profile.dailyMinutes).toBe(10);
  });

  it("rejects short passwords and bad email on sign-up only", () => {
    const r = validateProfileForm({ ...good, password: "short", email: "nope" }, "signup");
    expect(r.ok).toBe(false);
    expect(Object.keys(r.fields).sort()).toEqual(["email", "password"]);
    expect(validateProfileForm({ ...good, password: "", email: "" }, "settings").ok).toBe(true);
  });

  it("enforces the daily minutes range and whole numbers", () => {
    for (const bad of ["4", "61", "7.5", "", "abc"]) {
      expect(validateProfileForm({ ...good, dailyMinutes: bad }, "settings").fields["profile.dailyMinutes"]).toBeTruthy();
    }
    expect(validateProfileForm({ ...good, dailyMinutes: "5" }, "settings").ok).toBe(true);
    expect(validateProfileForm({ ...good, dailyMinutes: "60" }, "settings").ok).toBe(true);
  });

  it("requires choices, limits the goal to 200 characters and checks the zone", () => {
    const r = validateProfileForm({ ...good, ageBand: "", studyLevel: "x", goal: "a".repeat(201), timezone: "Not/AZone" }, "settings");
    expect(Object.keys(r.fields).sort()).toEqual(["profile.ageBand", "profile.goal", "profile.studyLevel", "profile.timezone"]);
    expect(validateProfileForm({ ...good, goal: "a".repeat(200) }, "settings").ok).toBe(true);
  });

  it("requires a name of 1 to 80 characters", () => {
    expect(validateProfileForm({ ...good, name: "   " }, "settings").fields.name).toBeTruthy();
    expect(validateProfileForm({ ...good, name: "a".repeat(81) }, "settings").fields.name).toBeTruthy();
  });
});

describe("valuesFromUser", () => {
  it("fills the settings form from an account and clears the password", () => {
    const v = valuesFromUser({ name: "Ada", email: "a@b.co", profile: { ageBand: "18-24", studyLevel: "college", goal: "", dailyMinutes: 15, timezone: "UTC", reminders: false } });
    expect(v.dailyMinutes).toBe("15");
    expect(v.password).toBe("");
  });
});

describe("countdownText and timezoneOptions", () => {
  it("reports characters left or over the limit", () => {
    expect(countdownText(0, 200)).toBe("200 characters left");
    expect(countdownText(201, 200)).toBe("1 over the 200-character limit");
  });
  it("always lists the current zone first when it is not in the supported list", () => {
    expect(timezoneOptions("Mars/Olympus")[0]).toBe("Mars/Olympus");
  });
});
