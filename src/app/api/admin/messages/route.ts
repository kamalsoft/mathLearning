// GET (admin) → every message with its readBy list. POST (admin) { title, body, audience, group?, userId? } → 201 { message }.
import { NextResponse } from "next/server";
import { authErrorResponse, requireAdmin } from "@/lib/auth/guard";
import { createMessage, loadMessages, messageErrorResponse } from "@/lib/messageStore";
import { readJsonBody } from "@/lib/validateState";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const messages = [...loadMessages().messages].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return NextResponse.json({ messages });
  } catch (err) {
    const res = authErrorResponse(err);
    if (res) return res;
    throw err;
  }
}

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const read = await readJsonBody(request);
  if (!read.ok) return NextResponse.json({ error: read.error }, { status: read.status });
  const body = read.body as Record<string, unknown> | null;
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return NextResponse.json({ error: "body must be a JSON object" }, { status: 422 });
  }
  try {
    const message = await createMessage({ title: body.title, body: body.body, audience: body.audience, group: body.group, userId: body.userId }, auth.user.id);
    return NextResponse.json({ message }, { status: 201 });
  } catch (err) {
    const res = messageErrorResponse(err) ?? authErrorResponse(err);
    if (res) return res;
    throw err;
  }
}
