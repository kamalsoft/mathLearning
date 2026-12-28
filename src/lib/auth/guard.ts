// Route guards. requireUser returns the caller's identity and data directory, or a 401 response to return as-is.
import { NextResponse } from "next/server";
import { StateFileError } from "../atomicJson";
import { userDataDir } from "../apiPaths";
import { AccountError, demoExpired, type PublicUser } from "./userStore";
import { clearSessionCookie, getSessionUser, readSessionToken } from "./sessions";
import type { DemoSection } from "../demoAccess";
import { demoSectionOpen } from "../demoAccessStore";
import { endDemoVisitor } from "../demoStore";

export interface AuthContext { user: PublicUser; userDir: string }

export async function requireUser(request: Request): Promise<AuthContext | NextResponse> {
  const token = readSessionToken(request);
  const user = token ? await getSessionUser(token) : null;
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  // An expired demo ends here: its session, account and data are removed and the visitor starts a new demo.
  if (demoExpired(user)) {
    await endDemoVisitor(user.id);
    const res = NextResponse.json({ error: "Your demo has ended. Start a new one.", demoEnded: true }, { status: 401 });
    clearSessionCookie(res);
    return res;
  }
  return { user, userDir: userDataDir(user.id) };
}

export async function requireAdmin(request: Request): Promise<AuthContext | NextResponse> {
  const ctx = await requireUser(request);
  if (ctx instanceof NextResponse) return ctx;
  if (ctx.user.role !== "admin") return NextResponse.json({ error: "Admins only" }, { status: 403 });
  return ctx;
}

// Learners and admins always pass. A demo account passes only when the admin has switched the section on.
// Demo visitors never submit or upload work, whatever the section switch says. Learners and admins pass.
export async function requireSubmitting(request: Request, section: DemoSection): Promise<AuthContext | NextResponse> {
  const ctx = await requireUser(request);
  if (ctx instanceof NextResponse) return ctx;
  if (!ctx.user.isDemo) return ctx;
  return NextResponse.json({ error: "Available after you sign up to the app", section }, { status: 403 });
}

export async function requireSection(request: Request, section: DemoSection): Promise<AuthContext | NextResponse> {
  const ctx = await requireUser(request);
  if (ctx instanceof NextResponse) return ctx;
  if (!ctx.user.isDemo || demoSectionOpen(section)) return ctx;
  return NextResponse.json({ error: "Available after you sign up to the app", section }, { status: 403 });
}

// Maps account and file errors to responses. Returns null for anything unexpected so the route rethrows it.
export function authErrorResponse(err: unknown): NextResponse | null {
  if (err instanceof AccountError) {
    return NextResponse.json(err.fields ? { error: err.message, fields: err.fields } : { error: err.message }, { status: err.status });
  }
  if (err instanceof StateFileError) return NextResponse.json({ error: "account file unreadable" }, { status: 500 });
  return null;
}
