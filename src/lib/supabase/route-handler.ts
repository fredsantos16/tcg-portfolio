import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { requireSupabasePublicEnv } from "@/lib/supabase/public-env";

type CookieOptions = Parameters<NextResponse["cookies"]["set"]>[2];

type PendingCookie = {
  name: string;
  value: string;
  options?: CookieOptions;
};

/**
 * Supabase client for App Router route handlers. Session cookies from
 * `exchangeCodeForSession` must be written on the outgoing NextResponse —
 * `cookies()` from `next/headers` does not attach them to redirects.
 */
export function createRouteHandlerClient(request: NextRequest) {
  const { url, key } = requireSupabasePublicEnv();
  const pendingCookies = new Map<string, PendingCookie>();

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value, options } of cookiesToSet) {
          pendingCookies.set(name, { name, value, options });
          request.cookies.set(name, value);
        }
      },
    },
  });

  function redirect(redirectUrl: URL | string): NextResponse {
    const response = NextResponse.redirect(redirectUrl);
    for (const { name, value, options } of pendingCookies.values()) {
      response.cookies.set(name, value, options);
    }
    return response;
  }

  return { supabase, redirect };
}