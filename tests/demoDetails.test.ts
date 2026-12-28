// Demo details are required before a demo starts: the route refuses an incomplete lead and saves a complete one.
// The demo theme is always light. SQLite and data directories are temp only; the real data/ folder is never touched.
import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { closeDb, getDb } from "../src/lib/db/connection";
import { countUsers, findUserById } from "../src/lib/db/repositories/users";
import { findLeadByDemoUser, listLeads } from "../src/lib/db/repositories/leads";
import { effectiveTheme } from "../src/lib/theme";
import { tempDir } from "./support/tempDb";

const dir = tempDir("mma-demo-details-");
const saved = { store: process.env.MMA_STORE, file: process.env.MMA_DB_FILE };
process.env.MMA_STORE = "sqlite";
process.env.MMA_DB_FILE = path.join(dir, "mma.sqlite");

vi.mock("@/lib/apiPaths", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/apiPaths")>();
  const p = await import("node:path");
  const f = await import("node:fs");
  const os = await import("node:os");
  const root = f.mkdtempSync(p.join(os.tmpdir(), "demo-details-data-"));
  return { ...actual, DATA_DIR: root, userDataDir: (id: string) => p.join(root, "users", id) };
});

const { POST } = await import("../src/app/api/auth/demo/route");

const complete = { name: "Asha Verma", email: "asha@example.com", phone: "+91 98765 43210", willingness: "one_month", marketingConsent: false };
const post = (body?: unknown) =>
  POST(new Request("http://test/api/auth/demo", {
    method: "POST", headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body),
  }));

beforeAll(() => { getDb(); });
afterAll(() => {
  closeDb();
  if (saved.store === undefined) delete process.env.MMA_STORE; else process.env.MMA_STORE = saved.store;
  if (saved.file === undefined) delete process.env.MMA_DB_FILE; else process.env.MMA_DB_FILE = saved.file;
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("demo sign-up requires the details", () => {
  it.each([
    ["no name", { ...complete, name: "" }, "name"],
    ["no email", { ...complete, email: "" }, "email"],
    ["no willingness", { ...complete, willingness: undefined }, "willingness"],
  ])("returns 422 with the field for %s and creates no account", async (_label, body, field) => {
    const users = countUsers(getDb());
    const leads = listLeads(getDb(), { limit: 100, offset: 0 }).length;
    const res = await post(body);
    expect(res.status).toBe(422);
    const json = await res.json();
    expect(json.fields).toHaveProperty(field);
    expect(countUsers(getDb())).toBe(users);
    expect(listLeads(getDb(), { limit: 100, offset: 0 }).length).toBe(leads);
  });

  it("returns 422 with no body at all and creates no account", async () => {
    const users = countUsers(getDb());
    const res = await post();
    expect(res.status).toBe(422);
    expect(countUsers(getDb())).toBe(users);
  });

  it("creates the demo account and saves the lead linked to it", async () => {
    const users = countUsers(getDb());
    const res = await post(complete);
    expect(res.status).toBe(200);
    const { user } = await res.json();
    expect(user.isDemo).toBe(true);
    expect(countUsers(getDb())).toBe(users + 1);
    const lead = listLeads(getDb(), { limit: 100, offset: 0 }).find((l) => l.demoUserId === user.id);
    expect(lead).toMatchObject({ name: "Asha Verma", email: "asha@example.com", phone: "+919876543210", willingness: "one_month", marketingConsent: false, source: "demo" });
  });

  it("stores the visitor's name, trimmed, as the demo user's name", async () => {
    const res = await post({ ...complete, name: "  Ravi Kumar  ", email: "ravi@example.com" });
    expect(res.status).toBe(200);
    const { user } = await res.json();
    expect(user.name).toBe("Ravi Kumar");
    expect(findUserById(getDb(), user.id)?.name).toBe("Ravi Kumar");
  });

  it("saves the user name and the lead together, and a second visitor keeps their own name", async () => {
    const a = await (await post({ ...complete, name: "Meera Iyer", email: "meera@example.com" })).json();
    const b = await (await post({ ...complete, name: "Dev Shah", email: "dev@example.com" })).json();
    expect(a.user.name).toBe("Meera Iyer");
    expect(b.user.name).toBe("Dev Shah");
    expect(findUserById(getDb(), a.user.id)?.name).toBe("Meera Iyer");
    expect(findLeadByDemoUser(getDb(), a.user.id)?.name).toBe("Meera Iyer");
    expect(findLeadByDemoUser(getDb(), b.user.id)?.name).toBe("Dev Shah");
  });

  it("rejects a name over 80 characters and creates no account", async () => {
    const users = countUsers(getDb());
    const res = await post({ ...complete, name: "a".repeat(81), email: "long@example.com" });
    expect(res.status).toBe(422);
    expect(countUsers(getDb())).toBe(users);
  });
});

describe("effectiveTheme for a demo user", () => {
  it("is light even when the stored theme is dark", () => {
    expect(effectiveTheme({ isDemo: true, theme: "dark" }, "dark", false)).toBe("light");
  });

  it("is light even when the account says dark and the OS is dark", () => {
    expect(effectiveTheme({ isDemo: true, theme: "dark" }, "dark", true)).toBe("light");
  });

  it("is light for system too", () => {
    expect(effectiveTheme({ isDemo: true, theme: "system" }, "system", true)).toBe("light");
  });
});
