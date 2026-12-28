/**
 * Postgres.js options tuned for Vercel serverless + Supabase/Neon poolers.
 */

export function hostFromDatabaseUrl(connectionString: string): string | null {
  try {
    const normalized = connectionString.replace(/^postgresql:/i, "http:");
    return new URL(normalized).hostname;
  } catch {
    return null;
  }
}

export function shouldRequireSsl(connectionString: string): boolean {
  const lower = connectionString.toLowerCase();
  if (
    lower.includes("sslmode=require") ||
    lower.includes("sslmode=verify-full") ||
    lower.includes("ssl=true")
  ) {
    return true;
  }
  const host = hostFromDatabaseUrl(connectionString);
  if (!host) {
    return false;
  }
  return (
    host.endsWith(".supabase.com") ||
    host.endsWith(".supabase.co") ||
    host.endsWith(".neon.tech")
  );
}

export function postgresOptionsForServerless(connectionString: string) {
  const onVercel = Boolean(process.env.VERCEL);
  return {
    prepare: false as const,
    max: onVercel ? 1 : 10,
    idle_timeout: 20,
    connect_timeout: 15,
    // Seconds. A query that cannot get the single Vercel connection, or that
    // the server never finishes, must fail so the page can show a retry.
    queue_timeout: 8,
    query_timeout: 8,
    ...(shouldRequireSsl(connectionString) ? { ssl: "require" as const } : {}),
  };
}

/** Safe one-line hint for logs when DATABASE_URL looks wrong (no password). */
export function describeDatabaseUrl(connectionString: string): string {
  try {
    const normalized = connectionString.replace(/^postgresql:/i, "http:");
    const url = new URL(normalized);
    const user = url.username ? `${url.username}@` : "";
    const params = url.search ? url.search : "";
    return `postgresql://${user}${url.hostname}:${url.port || "5432"}${url.pathname}${params}`;
  } catch {
    return "postgresql://(invalid DATABASE_URL)";
  }
}