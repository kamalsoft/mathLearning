// GET (admin) → { users } without password hashes, with status, role, group, last sign-in and a per-learner summary.
import { NextResponse } from "next/server";
import { authErrorResponse, requireAdmin } from "@/lib/auth/guard";
import { listPublicUsers } from "@/lib/auth/userStore";
import { userDataDir } from "@/lib/apiPaths";
import { userSummary } from "@/lib/adminReport";
import { loadUserData } from "@/lib/userData";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const users = listPublicUsers().map((u) => {
      const data = loadUserData(userDataDir(u.id));
      return { ...u, status: u.status ?? "approved", summary: userSummary(data.state, data.attempts.length) };
    });
    return NextResponse.json({ users });
  } catch (err) {
    const res = authErrorResponse(err);
    if (res) return res;
    throw err;
  }
}
