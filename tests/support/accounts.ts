// Test helper: a signup that came back pending (no cookie) is approved by the store and then signed in.
import { POST as signin } from "@/app/api/auth/signin/route";
import { updateUserByAdmin } from "@/lib/auth/userStore";

export async function approvePending(signupRes: Response, email: string, password: string): Promise<string> {
  const body = await signupRes.clone().json() as { user: { id: string }; pending?: boolean };
  if (!body.pending) return "";
  await updateUserByAdmin("test-admin", body.user.id, { status: "approved" });
  const res = await signin(new Request("http://localhost/api/auth/signin", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  }));
  const m = /mma_session=([^;]+)/.exec(res.headers.get("set-cookie") ?? "");
  if (!m) throw new Error("approved account could not sign in");
  return `mma_session=${m[1]}`;
}

export const PROFILE = { ageBand: "25-44", studyLevel: "professional", goal: "", dailyMinutes: 15, timezone: "Europe/London", reminders: false };
export const PASSWORD = "correct-horse-1";

export const reqJson = (url: string, method: string, body?: unknown, cookie?: string) =>
  new Request(`http://localhost${url}`, {
    method,
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });

export const cookieOf = (res: Response) => `mma_session=${/mma_session=([^;]+)/.exec(res.headers.get("set-cookie") ?? "")![1]}`;
export const params = <T extends Record<string, string>>(p: T) => ({ params: Promise.resolve(p) });
