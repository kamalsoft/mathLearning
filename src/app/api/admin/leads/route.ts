// GET (admin) ?segment=demo&search&willingness&page&pageSize → one page of demo-visitor leads. Bad values → 422.
// Registered learners are served by /api/admin/users, so the only segment here is "demo".
import { NextResponse } from "next/server";
import { authErrorResponse, requireAdmin } from "@/lib/auth/guard";
import { getDb, sqliteStore } from "@/lib/db/connection";
import { countLeads, listLeads } from "@/lib/db/repositories/leads";
import { WILLINGNESS } from "@/lib/leads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PAGE_SIZE_MAX = 100;
const SEARCH_MAX = 80;
const isInt = (s: string) => /^\d+$/.test(s);

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;

  const q = new URL(request.url).searchParams;
  const fields: Record<string, string> = {};
  const segment = q.get("segment") ?? "demo";
  if (segment !== "demo") fields.segment = "segment must be demo";
  const search = (q.get("search") ?? "").trim();
  if (Array.from(search).length > SEARCH_MAX) fields.search = `search must be at most ${SEARCH_MAX} characters`;
  const willingness = q.get("willingness") ?? "";
  if (willingness !== "" && !WILLINGNESS.includes(willingness as (typeof WILLINGNESS)[number])) fields.willingness = `willingness must be one of ${WILLINGNESS.join(", ")}`;
  const page = q.get("page") ?? "1";
  if (!isInt(page) || Number(page) < 1) fields.page = "page must be a whole number from 1";
  const pageSizeRaw = q.get("pageSize") ?? "25";
  if (!isInt(pageSizeRaw) || Number(pageSizeRaw) < 1) fields.pageSize = `pageSize must be a whole number from 1 to ${PAGE_SIZE_MAX}`;
  if (Object.keys(fields).length > 0) return NextResponse.json({ error: "invalid query", fields }, { status: 422 });

  if (!sqliteStore()) return NextResponse.json({ error: "Leads need the SQLite store." }, { status: 503 });
  try {
    const pageSize = Math.min(Number(pageSizeRaw), PAGE_SIZE_MAX);
    const pageNo = Number(page);
    const db = getDb();
    const filter = { search, willingness: willingness || undefined };
    const matched = countLeads(db, filter);
    const leads = listLeads(db, { ...filter, limit: pageSize, offset: (pageNo - 1) * pageSize })
      .map(({ demoUserId: _omit, ...lead }) => lead);
    return NextResponse.json({ segment, total: countLeads(db, {}), matched, page: pageNo, pageSize, leads });
  } catch (err) {
    const res = authErrorResponse(err);
    if (res) return res;
    throw err;
  }
}
