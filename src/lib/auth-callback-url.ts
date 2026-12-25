export type AuthFlowMode = "login" | "register";

/**
 * URL absoluto para `/auth/callback` com `mode` e opcionalmente `invite`.
 * Partilhado por magic link e OAuth (Supabase redirectTo).
 */
export function buildAuthCallbackUrl(
  appOrigin: string,
  mode: AuthFlowMode,
  inviteCode?: string,
): string {
  const base = appOrigin.replace(/\/$/, "");
  const params = new URLSearchParams({ mode });
  const normalizedInvite = inviteCode?.trim().toUpperCase();
  if (mode === "register" && normalizedInvite) {
    params.set("invite", normalizedInvite);
  }
  return `${base}/auth/callback?${params.toString()}`;
}

/** Origem da app para redirects de auth (produção fixa; dev/preview via header). */
export function resolveAppOrigin(request: Request): string {
  const fromEnv = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (fromEnv) {
    return fromEnv.replace(/\/$/, "");
  }
  const origin = request.headers.get("origin")?.trim();
  if (origin) {
    return origin.replace(/\/$/, "");
  }
  return "";
}