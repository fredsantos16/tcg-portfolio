import { NextResponse } from "next/server";
import { z } from "zod";
import { API_ERROR_PT, translateSupabaseAuthError } from "@/lib/api-messages-pt";
import {
  buildAuthCallbackUrl,
  resolveAppOrigin,
} from "@/lib/auth-callback-url";
import { validateInviteCode } from "@/lib/invites";
import { createClient } from "@/lib/supabase/server";

const bodySchema = z.object({
  provider: z.enum(["google", "apple"]),
  mode: z.enum(["login", "register"]).default("login"),
  inviteCode: z.string().optional(),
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

  const { provider, mode, inviteCode } = parsed.data;
  const appOrigin = resolveAppOrigin(request);

  if (!appOrigin) {
    return NextResponse.json(
      { error: "URL da aplicação em falta. Define NEXT_PUBLIC_APP_URL." },
      { status: 500 },
    );
  }

  let inviteForRedirect: string | undefined;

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
    inviteForRedirect = invite.code;
  }

  const redirectTo = buildAuthCallbackUrl(appOrigin, mode, inviteForRedirect);
  const supabase = await createClient();

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo,
      ...(provider === "apple" ? { scopes: "name email" } : {}),
      queryParams:
        provider === "google"
          ? { prompt: "select_account", access_type: "online" }
          : undefined,
    },
  });

  if (error || !data.url) {
    return NextResponse.json(
      { error: translateSupabaseAuthError(error?.message ?? "oauth") },
      { status: 400 },
    );
  }

  return NextResponse.json({ url: data.url });
}