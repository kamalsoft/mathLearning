// GET (signed-in) → { messages } visible to the caller (everyone, their group, or them), newest first, each with a read flag.
import { NextResponse } from "next/server";
import { authErrorResponse, requireUser } from "@/lib/auth/guard";
import { messagesForUser } from "@/lib/messageStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  try {
    return NextResponse.json({ messages: messagesForUser(auth.user) });
  } catch (err) {
    const res = authErrorResponse(err);
    if (res) return res;
    throw err;
  }
}
