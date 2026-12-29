import { NextResponse } from "next/server";
import { API_ERROR_PT } from "@/lib/api-messages-pt";
import { runDbSafe } from "@/lib/db-errors";
import { listSavedPlayMatches, saveCompletedPlayMatch } from "@/lib/play/persist";
import { summarizePlayStats } from "@/lib/play/stats";
import { parseSavedPlayMatch } from "@/lib/play/validate-saved";
import {
  databaseUnavailableResponse,
  requireProfileForApi,
} from "@/lib/require-profile-api";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: API_ERROR_PT.unauthorized }, { status: 401 });
  }

  const profileGate = await requireProfileForApi(user.id);
  if (!profileGate.ok) {
    return profileGate.response;
  }

  const listResult = await runDbSafe("play.matches.list", () =>
    listSavedPlayMatches(profileGate.profile.id),
  );
  if (!listResult.ok) {
    return databaseUnavailableResponse(listResult.failure);
  }

  return NextResponse.json({
    matches: listResult.value,
    stats: summarizePlayStats(listResult.value),
  });
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: API_ERROR_PT.unauthorized }, { status: 401 });
  }

  const profileGate = await requireProfileForApi(user.id);
  if (!profileGate.ok) {
    return profileGate.response;
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: API_ERROR_PT.invalidJson }, { status: 400 });
  }

  let match;
  try {
    match = parseSavedPlayMatch(json);
  } catch {
    return NextResponse.json({ error: API_ERROR_PT.invalidRequest }, { status: 400 });
  }

  const saveResult = await runDbSafe("play.matches.save", () =>
    saveCompletedPlayMatch(profileGate.profile.id, match),
  );
  if (!saveResult.ok) {
    return databaseUnavailableResponse(saveResult.failure);
  }

  return NextResponse.json({ ok: true, id: match.id });
}
