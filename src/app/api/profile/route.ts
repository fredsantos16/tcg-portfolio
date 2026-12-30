import { NextResponse } from "next/server";
import { z } from "zod";
import { API_ERROR_PT } from "@/lib/api-messages-pt";
import { parseDisplayName } from "@/lib/display-name";
import { updateProfileDisplayName } from "@/lib/profiles";
import { requireProfileForApi } from "@/lib/require-profile-api";
import { createClient } from "@/lib/supabase/server";

const patchSchema = z.object({
  displayName: z.string(),
});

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

  return NextResponse.json({
    displayName: profileGate.profile.displayName,
  });
}

export async function PATCH(request: Request) {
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

  const parsedBody = patchSchema.safeParse(json);
  if (!parsedBody.success) {
    return NextResponse.json({ error: API_ERROR_PT.invalidRequest }, { status: 400 });
  }

  const parsedName = parseDisplayName(parsedBody.data.displayName);
  if (!parsedName.ok) {
    return NextResponse.json({ error: parsedName.error }, { status: 400 });
  }

  const updated = await updateProfileDisplayName(user.id, parsedName.value);
  if (!updated.ok) {
    return NextResponse.json(
      { error: "database_unavailable", message: updated.failure.userHint },
      { status: 503 },
    );
  }

  return NextResponse.json({
    displayName: updated.profile.displayName,
  });
}
