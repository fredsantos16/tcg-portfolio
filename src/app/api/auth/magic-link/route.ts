import { NextResponse } from "next/server";
import { z } from "zod";
import { API_ERROR_PT, translateSupabaseAuthError } from "@/lib/api-messages-pt";
import { buildAuthCallbackUrl, resolveAppOrigin } from "@/lib/auth-callback-url";
import { parseDisplayName } from "@/lib/display-name";
import { validateInviteCode } from "@/lib/invites";
import { createClient } from "@/lib/supabase/server";

const bodySchema = z.object({
  email: z.string().email(),
  inviteCode: z.string().optional(),
  displayName: z.string().optional(),
  mode: z.enum(["login", "register"]).default("login"),
});

export async function POST(request: Request) {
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

  const { email, inviteCode, displayName, mode } = parsed.data;
  const appOrigin = resolveAppOrigin(request);
  if (!appOrigin) {
    return NextResponse.json(
      { error: "URL da aplicação em falta. Define NEXT_PUBLIC_APP_URL." },
      { status: 500 },
    );
  }
  const supabase = await createClient();

  if (mode === "register") {
    if (!inviteCode?.trim()) {
      return NextResponse.json(
        { error: API_ERROR_PT.inviteRequired },
        { status: 400 },
      );
    }

    const parsedName = parseDisplayName(displayName);
    if (!parsedName.ok) {
      return NextResponse.json({ error: parsedName.error }, { status: 400 });
    }

    const invite = await validateInviteCode(inviteCode);
    if (!invite) {
      return NextResponse.json(
        { error: API_ERROR_PT.inviteInvalid },
        { status: 403 },
      );
    }

    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: true,
        emailRedirectTo: buildAuthCallbackUrl(appOrigin, "register", invite.code),
        data: {
          invite_code: invite.code,
          display_name: parsedName.value,
        },
      },
    });

    if (error) {
      return NextResponse.json(
        { error: translateSupabaseAuthError(error.message) },
        { status: 400 },
      );
    }

    return NextResponse.json({ ok: true });
  }

  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: false,
      emailRedirectTo: buildAuthCallbackUrl(appOrigin, "login"),
    },
  });

  if (error) {
    return NextResponse.json(
      { error: translateSupabaseAuthError(error.message) },
      { status: 400 },
    );
  }

  return NextResponse.json({ ok: true });
}