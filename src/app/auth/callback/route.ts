import { type NextRequest, NextResponse } from "next/server";
import { validateInviteCode, redeemInvite } from "@/lib/invites";
import { ensureProfile, getProfile } from "@/lib/profiles";
import { upsertTodayPortfolioSnapshot } from "@/lib/portfolio";
import { createRouteHandlerClient } from "@/lib/supabase/route-handler";

function redirectWithSnapshotFlag(
  redirect: (url: URL | string) => NextResponse,
  origin: string,
  snapshotFailed: boolean,
): NextResponse {
  const destination = new URL("/collection", origin);
  if (snapshotFailed) {
    destination.searchParams.set("snapshot", "failed");
  }
  return redirect(destination);
}

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const mode = url.searchParams.get("mode");
  const inviteCode = url.searchParams.get("invite");

  if (!code) {
    return NextResponse.redirect(new URL("/login?error=missing_code", url.origin));
  }

  let supabase: ReturnType<typeof createRouteHandlerClient>["supabase"];
  let redirect: ReturnType<typeof createRouteHandlerClient>["redirect"];

  try {
    ({ supabase, redirect } = createRouteHandlerClient(request));
  } catch (err) {
    console.error("[auth/callback] Supabase client init failed:", err);
    return NextResponse.redirect(new URL("/login?error=config", url.origin));
  }

  let exchangeError: Error | null = null;
  let user: { id: string; email?: string; user_metadata: Record<string, unknown> } | null =
    null;

  try {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    exchangeError = error;
    user = data.user;
  } catch (err) {
    console.error("[auth/callback] exchangeCodeForSession threw:", err);
    return redirect(new URL("/login?error=auth", url.origin));
  }

  if (exchangeError || !user) {
    console.error(
      "[auth/callback] exchangeCodeForSession failed:",
      exchangeError?.message ?? "no user",
    );
    return redirect(new URL("/login?error=auth", url.origin));
  }

  // Google OAuth often returns `user_metadata: null`; avoid throwing before mode branch.
  const userMeta = (user.user_metadata ?? {}) as {
    invite_code?: string;
    display_name?: string;
  };
  const inviteToUse = inviteCode ?? userMeta.invite_code ?? undefined;

  if (mode === "register") {
    try {
      const existingProfile = await getProfile(user.id);
      if (existingProfile) {
        let snapshotFailed = false;
        try {
          await upsertTodayPortfolioSnapshot(existingProfile.id);
        } catch (snapshotErr) {
          snapshotFailed = true;
          console.error(
            "[auth/callback] register-existing snapshot failed:",
            snapshotErr,
          );
        }
        return redirectWithSnapshotFlag(redirect, url.origin, snapshotFailed);
      }
    } catch (err) {
      console.error("[auth/callback] register profile lookup failed:", err);
      return redirect(new URL("/register?error=callback", url.origin));
    }

    if (!inviteToUse) {
      await supabase.auth.signOut();
      return redirect(new URL("/register?error=invite", url.origin));
    }

    let snapshotFailed = false;
    try {
      const invite = await validateInviteCode(inviteToUse);
      if (!invite) {
        await supabase.auth.signOut();
        return redirect(new URL("/register?error=invite", url.origin));
      }

      const profile = await ensureProfile(
        user.id,
        userMeta.display_name ?? user.email?.split("@")[0],
      );
      await redeemInvite(invite.id);
      try {
        await upsertTodayPortfolioSnapshot(profile.id);
      } catch (snapshotErr) {
        snapshotFailed = true;
        console.error("[auth/callback] register snapshot failed:", snapshotErr);
      }
    } catch (err) {
      console.error("[auth/callback] register post-auth failed:", err);
      try {
        await supabase.auth.signOut();
      } catch (signOutErr) {
        console.error("[auth/callback] signOut after register failure:", signOutErr);
      }
      return redirect(new URL("/register?error=callback", url.origin));
    }

    return redirectWithSnapshotFlag(redirect, url.origin, snapshotFailed);
  }

  let snapshotFailed = false;
  try {
    const profile = await getProfile(user.id);
    if (!profile) {
      await supabase.auth.signOut();
      return redirect(new URL("/register?error=no_profile", url.origin));
    }

    try {
      await upsertTodayPortfolioSnapshot(profile.id);
    } catch (snapshotErr) {
      snapshotFailed = true;
      console.error("[auth/callback] login snapshot failed:", snapshotErr);
    }
  } catch (err) {
    console.error("[auth/callback] login post-auth failed:", err);
    return redirectWithSnapshotFlag(redirect, url.origin, true);
  }

  return redirectWithSnapshotFlag(redirect, url.origin, snapshotFailed);
}