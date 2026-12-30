import { type NextRequest, NextResponse } from "next/server";
import { assertSupabaseProjectUrl } from "@/lib/supabase/public-env";
import { updateSession } from "@/lib/supabase/middleware";

const PUBLIC_PATHS = [
  "/",
  "/login",
  "/register",
  "/auth/callback",
  "/api/sync",
];

function isPublic(pathname: string): boolean {
  if (PUBLIC_PATHS.includes(pathname)) {
    return true;
  }
  if (pathname.startsWith("/api/auth/")) {
    return true;
  }
  // As rotas de sync autenticam-se com o SYNC_SECRET (`sync-auth.ts`), não com sessão.
  if (pathname.startsWith("/api/sync/")) {
    return true;
  }
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/icons") ||
    pathname.startsWith("/manifest")
  ) {
    return true;
  }
  return /\.(?:svg|png|jpg|jpeg|webp|ico|webmanifest)$/.test(pathname);
}

export async function middleware(request: NextRequest) {
  const response = await updateSession(request);
  const { pathname } = request.nextUrl;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  let user: { id: string } | null = null;
  if (url && key) {
    assertSupabaseProjectUrl(url);
    const { createServerClient } = await import("@supabase/ssr");
    const supabase = createServerClient(url, key, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll() {
          // refreshed in updateSession
        },
      },
    });
    const { data } = await supabase.auth.getUser();
    user = data.user;
  }

  if (user && (pathname === "/login" || pathname === "/register")) {
    return NextResponse.redirect(new URL("/collection", request.url));
  }

  if (isPublic(pathname)) {
    return response;
  }

  if (!url || !key) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "config" }, { status: 503 });
    }
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("error", "config");
    return NextResponse.redirect(loginUrl);
  }

  if (!user) {
    // O Scan faz fetch JSON; um 307 para /login devolve HTML e o cliente
    // mostrava «Resposta inesperada do servidor.»
    if (pathname.startsWith("/api/")) {
      const unauthorized = NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      for (const cookie of response.cookies.getAll()) {
        unauthorized.cookies.set(cookie);
      }
      return unauthorized;
    }
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return response;
}

// user resolved above for protected routes
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)",
  ],
};