import { NextResponse } from "next/server";
import { validateInviteCode, redeemInvite } from "@/lib/invites";
import { ensureProfile, getProfile } from "@/lib/profiles";
import { upsertTodayPortfolioSnapshot } from "@/lib/portfolio";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const mode = url.searchParams.get("mode");
  const inviteCode = url.searchParams.get("invite");

  if (!code) {
    return NextResponse.redirect(new URL("/login?error=missing_code", url.origin));
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.user) {
    return NextResponse.redirect(new URL("/login?error=auth", url.origin));
  }

  const user = data.user;
  const existingMeta = user.user_metadata as { invite_code?: string };
  const inviteToUse =
    inviteCode ?? existingMeta.invite_code ?? undefined;

  if (mode === "register") {
    if (!inviteToUse) {
      await supabase.auth.signOut();
      return NextResponse.redirect(
        new URL("/register?error=invite", url.origin),
      );
    }
    const invite = await validateInviteCode(inviteToUse);
    if (!invite) {
      await supabase.auth.signOut();
      return NextResponse.redirect(
        new URL("/register?error=invite", url.origin),
      );
    }

    const profile = await ensureProfile(
      user.id,
      (user.user_metadata as { display_name?: string }).display_name ??
        user.email?.split("@")[0],
    );
    await redeemInvite(invite.id);
    await upsertTodayPortfolioSnapshot(profile.id);
    return NextResponse.redirect(new URL("/collection", url.origin));
  }

  const profile = await getProfile(user.id);
  if (!profile) {
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL("/register?error=no_profile", url.origin));
  }

  await upsertTodayPortfolioSnapshot(profile.id);
  return NextResponse.redirect(new URL("/collection", url.origin));
}