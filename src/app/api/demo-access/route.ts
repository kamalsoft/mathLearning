// GET (any signed-in user) → the demo section switches, read-only. The client uses it to grey tabs for demo visitors.
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/guard";
import { loadDemoAccess } from "@/lib/demoAccessStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  try {
    return NextResponse.json(loadDemoAccess());
  } catch {
    return NextResponse.json({ error: "demo access file unreadable" }, { status: 500 });
  }
}
