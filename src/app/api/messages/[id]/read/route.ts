// POST (signed-in) → marks a message read for the caller. Messages the caller cannot see return 404.
import { NextResponse } from "next/server";
import { authErrorResponse, requireUser } from "@/lib/auth/guard";
import { markMessageRead, messageErrorResponse } from "@/lib/messageStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    await markMessageRead(id, auth.user);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const res = messageErrorResponse(err) ?? authErrorResponse(err);
    if (res) return res;
    throw err;
  }
}
