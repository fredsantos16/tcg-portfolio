import { NextResponse } from "next/server";
import { z } from "zod";
import { API_ERROR_PT, translateSupabaseAuthError } from "@/lib/api-messages-pt";
import { validateInviteCode } from "@/lib/invites";
import { createClient } from "@/lib/supabase/server";

const bodySchema = z.object({
  email: z.string().email(),
  inviteCode: z.string().optional(),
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

  const { email, inviteCode, mode } = parsed.data;
  const supabase = await createClient();

  if (mode === "register") {
    if (!inviteCode?.trim()) {
      return NextResponse.json(
        { error: API_ERROR_PT.inviteRequired },
        { status: 400 },
      );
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
        emailRedirectTo: `${process.env.NEXT_PUBLIC_APP_URL ?? request.headers.get("origin") ?? ""}/auth/callback?mode=register&invite=${encodeURIComponent(invite.code)}`,
        data: {
          invite_code: invite.code,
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
      emailRedirectTo: `${process.env.NEXT_PUBLIC_APP_URL ?? request.headers.get("origin") ?? ""}/auth/callback?mode=login`,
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