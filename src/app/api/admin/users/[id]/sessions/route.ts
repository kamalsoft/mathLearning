// POST (admin) → signs a learner out everywhere by removing all their sessions. Admins sign out their own session via Sign out.
import { NextResponse } from "next/server";
import { authErrorResponse, requireAdmin } from "@/lib/auth/guard";
import { findUserById } from "@/lib/auth/userStore";
import { removeSessionsForUsers } from "@/lib/auth/sessions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const user = UUID.test(id) ? findUserById(id) : undefined;
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });
  if (user.id === auth.user.id) return NextResponse.json({ error: "Use Sign out for your own session" }, { status: 422 });
  try {
    await removeSessionsForUsers([user.id]);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const res = authErrorResponse(err);
    if (res) return res;
    throw err;
  }
}
