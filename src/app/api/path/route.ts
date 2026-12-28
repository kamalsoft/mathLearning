// GET (signed-in) → the current learning path, read-only. Lets the browser unlock skills in the same order as the server gate.
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/guard";
import { loadPath } from "@/lib/pathStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  try {
    return NextResponse.json(loadPath());
  } catch {
    return NextResponse.json({ error: "path file unreadable" }, { status: 500 });
  }
}
