import { NextResponse } from "next/server";
import type { DbFailure } from "@/lib/db-errors";
import { lookupProfile, type ProfileRow } from "@/lib/profiles";

export function databaseUnavailableResponse(failure: DbFailure) {
  return NextResponse.json(
    {
      error: "database_unavailable",
      message: failure.userHint,
    },
    { status: 503 },
  );
}

type ApiProfileResult =
  | { ok: true; profile: ProfileRow }
  | { ok: false; response: NextResponse };

export async function requireProfileForApi(userId: string): Promise<ApiProfileResult> {
  const lookup = await lookupProfile(userId);
  if (!lookup.ok) {
    return { ok: false, response: databaseUnavailableResponse(lookup.failure) };
  }
  if (!lookup.profile) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Profile missing" }, { status: 403 }),
    };
  }
  return { ok: true, profile: lookup.profile };
}