// GET: streams a submission's uploaded file inline with its stored MIME type. Only the owner can read it.
import fs from "node:fs";
import { NextResponse } from "next/server";
import { getSubmission } from "@/lib/assignmentStore";
import { uploadPath } from "@/lib/assignmentUpload";
import { isUuid } from "@/lib/assignmentHttp";
import { requireSubmitting } from "@/lib/auth/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ id: string; sid: string }> }) {
  const auth = await requireSubmitting(request, "assignments");
  if (auth instanceof NextResponse) return auth;
  const { id, sid } = await params;
  if (!isUuid(id) || !isUuid(sid)) return NextResponse.json({ error: "ids must be UUIDs" }, { status: 400 });

  const sub = getSubmission(auth.userDir, id, sid);
  const upload = sub && sub.userId === auth.user.id ? sub.upload : null;
  const file = upload ? uploadPath(upload.file) : null;
  if (!upload || !file || !fs.existsSync(file)) return NextResponse.json({ error: "file not found" }, { status: 404 });

  const body = new Uint8Array(fs.readFileSync(file));
  // Header values must be ASCII without quotes; the display name is only used for the inline filename hint.
  const safeName = upload.originalName.replace(/[^\x20-\x7e]|["\\]/g, "_");
  return new Response(body, {
    headers: {
      "Content-Type": upload.mime,
      "Content-Length": String(body.byteLength),
      "Content-Disposition": `inline; filename="${safeName}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
