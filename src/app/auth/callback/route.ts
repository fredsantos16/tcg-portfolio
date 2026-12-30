import { type NextRequest, NextResponse } from "next/server";
import {
  PENDING_DISPLAY_NAME_COOKIE,
  decodePendingDisplayName,
  pendingDisplayNameCookieOptions,
  resolveSignupDisplayName,
} from "@/lib/display-name";
import { validateInviteCode, redeemInvite } from "@/lib/invites";
import { ensureProfile, lookupProfile } from "@/lib/profiles";
import { upsertTodayPortfolioSnapshot } from "@/lib/portfolio";
import { createRouteHandlerClient } from "@/lib/supabase/route-handler";

function clearPendingDisplayNameCookie(response: NextResponse): NextResponse {
  response.cookies.set(
    PENDING_DISPLAY_NAME_COOKIE,
    "",
    pendingDisplayNameCookieOptions(0),
  );
  return response;
}

function redirectAfterAuth(
  redirect: (url: URL | string) => NextResponse,
  origin: string,
  flags: { snapshotFailed?: boolean; dbUnavailable?: boolean },
): NextResponse {
  const destination = new URL("/collection", origin);
  if (flags.snapshotFailed) {
    destination.searchParams.set("snapshot", "failed");
  }
  if (flags.dbUnavailable) {
    destination.searchParams.set("db", "unavailable");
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
    const existingLookup = await lookupProfile(user.id);
    if (!existingLookup.ok) {
      console.error(
        "[auth/callback] register profile lookup failed:",
        existingLookup.failure.logMessage,
      );
      return clearPendingDisplayNameCookie(
        redirectAfterAuth(redirect, url.origin, { dbUnavailable: true }),
      );
    }
    if (existingLookup.profile) {
      let snapshotFailed = false;
      try {
        await upsertTodayPortfolioSnapshot(existingLookup.profile.id);
      } catch (snapshotErr) {
        snapshotFailed = true;
        console.error(
          "[auth/callback] register-existing snapshot failed:",
          snapshotErr,
        );
      }
      return clearPendingDisplayNameCookie(
        redirectAfterAuth(redirect, url.origin, { snapshotFailed }),
      );
    }

    if (!inviteToUse) {
      await supabase.auth.signOut();
      return clearPendingDisplayNameCookie(
        redirect(new URL("/register?error=invite", url.origin)),
      );
    }

    let snapshotFailed = false;
    try {
      const invite = await validateInviteCode(inviteToUse);
      if (!invite) {
        await supabase.auth.signOut();
        return clearPendingDisplayNameCookie(
          redirect(new URL("/register?error=invite", url.origin)),
        );
      }

      const signupName = resolveSignupDisplayName({
        metadataName: userMeta.display_name,
        cookieName: decodePendingDisplayName(
          request.cookies.get(PENDING_DISPLAY_NAME_COOKIE)?.value,
        ),
      });
      if (!signupName.ok) {
        await supabase.auth.signOut();
        return clearPendingDisplayNameCookie(
          redirect(new URL("/register?error=display_name", url.origin)),
        );
      }

      const ensured = await ensureProfile(user.id, signupName.value);
      if (!ensured.ok) {
        throw new Error(ensured.failure.logMessage);
      }
      const profile = ensured.profile;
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
      return clearPendingDisplayNameCookie(
        redirect(new URL("/register?error=callback", url.origin)),
      );
    }

    return clearPendingDisplayNameCookie(
      redirectAfterAuth(redirect, url.origin, { snapshotFailed }),
    );
  }

  let snapshotFailed = false;
  const loginLookup = await lookupProfile(user.id);
  if (!loginLookup.ok) {
    console.error(
      "[auth/callback] login post-auth failed:",
      loginLookup.failure.logMessage,
    );
    return redirectAfterAuth(redirect, url.origin, { dbUnavailable: true });
  }

  if (!loginLookup.profile) {
    await supabase.auth.signOut();
    return redirect(new URL("/register?error=no_profile", url.origin));
  }

  try {
    await upsertTodayPortfolioSnapshot(loginLookup.profile.id);
  } catch (snapshotErr) {
    snapshotFailed = true;
    console.error("[auth/callback] login snapshot failed:", snapshotErr);
  }

  return redirectAfterAuth(redirect, url.origin, { snapshotFailed });
}