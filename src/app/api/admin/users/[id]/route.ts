// PATCH (admin) body { status?: "approved"|"rejected", group?: string|null, role?: "admin"|"learner" } → { user }. Guards live in updateUserByAdmin.
import { NextResponse } from "next/server";
import { authErrorResponse, requireAdmin } from "@/lib/auth/guard";
import { updateUserByAdmin } from "@/lib/auth/userStore";
import { readJsonBody } from "@/lib/validateState";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "User not found" }, { status: 404 });
  const read = await readJsonBody(request);
  if (!read.ok) return NextResponse.json({ error: read.error }, { status: read.status });
  const body = read.body as Record<string, unknown> | null;
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return NextResponse.json({ error: "body must be a JSON object" }, { status: 422 });
  }
  try {
    const user = await updateUserByAdmin(auth.user.id, id, { status: body.status, group: body.group, role: body.role });
    return NextResponse.json({ user });
  } catch (err) {
    const res = authErrorResponse(err);
    if (res) return res;
    throw err;
  }
}
