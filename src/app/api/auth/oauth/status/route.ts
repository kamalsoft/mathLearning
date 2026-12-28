// GET → { google: boolean, github: boolean }: which providers have both id and secret configured. No secrets.
import { NextResponse } from "next/server";
import { providerStatus } from "@/lib/auth/oauthConfig";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json(providerStatus());
}
