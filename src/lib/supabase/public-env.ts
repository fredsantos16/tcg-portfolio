/**
 * Supabase project URL must be the dashboard "Project URL" root only — the client
 * appends /rest/v1 and other paths itself. A value like .../rest/v1 causes subtle failures.
 */
export function assertSupabaseProjectUrl(url: string): void {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL is not a valid URL. Use the project URL from Supabase settings (e.g. https://YOUR_PROJECT.supabase.co).",
    );
  }

  const path = parsed.pathname.replace(/\/+$/, "");
  if (path.length > 0) {
    throw new Error(
      `NEXT_PUBLIC_SUPABASE_URL must not include a path (got "${parsed.pathname}"). Use only the project root, e.g. https://YOUR_PROJECT.supabase.co — not .../rest/v1 or other API suffixes.`,
    );
  }
}

export function requireSupabasePublicEnv(): { url: string; key: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error("Supabase public env vars are not configured");
  }
  assertSupabaseProjectUrl(url);
  return { url, key };
}