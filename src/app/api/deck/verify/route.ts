import { NextResponse } from "next/server";
import { z } from "zod";
import { API_ERROR_PT } from "@/lib/api-messages-pt";
import { DECKLIST_MAX_CHARS } from "@/lib/decklist/parse";
import { verifyDecklistForUser } from "@/lib/decklist/verify";
import { runDbSafe } from "@/lib/db-errors";
import {
  databaseUnavailableResponse,
  requireProfileForApi,
} from "@/lib/require-profile-api";
import { createClient } from "@/lib/supabase/server";

const bodySchema = z.object({
  decklist: z.string().max(DECKLIST_MAX_CHARS),
});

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

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: API_ERROR_PT.invalidRequest }, { status: 400 });
  }

  const decklist = parsed.data.decklist.trim();
  if (!decklist) {
    return NextResponse.json(
      { error: "Cola uma decklist para verificar." },
      { status: 400 },
    );
  }

  const result = await runDbSafe("deck.verify", () =>
    verifyDecklistForUser(profileGate.profile.id, decklist),
  );
  if (!result.ok) {
    return databaseUnavailableResponse(result.failure);
  }

  return NextResponse.json(result.value);
}
