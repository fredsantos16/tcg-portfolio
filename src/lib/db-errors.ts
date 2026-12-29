/**
 * Classify Postgres / Drizzle errors for user-facing pages and API responses.
 * Never log or return raw connection strings.
 */

export type DbFailureReason = "not_configured" | "connection" | "query" | "unknown";

export type DbFailure = {
  reason: DbFailureReason;
  /** Safe for operators — no secrets. */
  logMessage: string;
  /** Short hint for UI (Portuguese). */
  userHint: string;
};

const NOT_CONFIGURED: DbFailure = {
  reason: "not_configured",
  logMessage: "DATABASE_URL is not set",
  userHint:
    "A ligação à base de dados não está configurada no servidor (DATABASE_URL).",
};

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

/** Drizzle wraps the Postgres error as `Failed query`; the cause has the real reason. */
function collectErrorText(err: unknown): string {
  const parts: string[] = [];
  const seen = new Set<unknown>();
  let current: unknown = err;
  while (current && !seen.has(current)) {
    seen.add(current);
    if (current instanceof Error) {
      parts.push(current.message);
      const code = (current as Error & { code?: unknown }).code;
      if (typeof code === "string" && code.trim()) {
        parts.push(code);
      }
      current = current.cause;
      continue;
    }
    parts.push(String(current));
    break;
  }
  return parts.join("\n");
}

function isMissingSchema(lower: string): boolean {
  return (
    lower.includes("does not exist") ||
    lower.includes("undefined_table") ||
    lower.includes("42p01") ||
    lower.includes("42704")
  );
}

/** Strip obvious secret patterns from error text before logging. */
export function redactSecrets(text: string): string {
  return text
    .replace(/postgres(ql)?:\/\/[^\s'"]+/gi, "postgresql://***")
    .replace(/password=[^\s&'"]+/gi, "password=***");
}

/**
 * Map thrown errors from postgres.js / Drizzle into a stable failure shape.
 */
export function classifyDbError(err: unknown): DbFailure {
  const raw = collectErrorText(err);
  const message = redactSecrets(raw);

  if (message.includes("DATABASE_URL is not set")) {
    return NOT_CONFIGURED;
  }

  const lower = message.toLowerCase();

  if (isMissingSchema(lower)) {
    return {
      reason: "query",
      logMessage: message,
      userHint:
        "Esquema em falta na base de dados — corre migrações (npm run db:migrate) no ambiente de produção.",
    };
  }

  if (
    lower.includes("econnrefused") ||
    lower.includes("enotfound") ||
    lower.includes("timeout") ||
    lower.includes("certificate") ||
    lower.includes("ssl") ||
    lower.includes("password authentication failed")
  ) {
    return {
      reason: "connection",
      logMessage: message,
      userHint:
        "Não foi possível falar com a base de dados. Confirma DATABASE_URL na Vercel (pooler Supabase :6543 ou Neon pooled, com SSL).",
    };
  }

  if (lower.includes("failed query")) {
    return {
      reason: "query",
      logMessage: message,
      userHint:
        "A consulta à base de dados falhou. Se acabaste de publicar uma alteração, confirma que as migrações Drizzle foram aplicadas.",
    };
  }

  return {
    reason: "unknown",
    logMessage: message,
    userHint: "Erro temporário na base de dados. Tenta de novo dentro de momentos.",
  };
}

export async function runDbSafe<T>(
  operation: string,
  fn: () => Promise<T>,
): Promise<{ ok: true; value: T } | { ok: false; failure: DbFailure }> {
  if (!isDatabaseConfigured()) {
    console.error(`[db] ${operation}:`, NOT_CONFIGURED.logMessage);
    return { ok: false, failure: NOT_CONFIGURED };
  }

  try {
    const value = await fn();
    return { ok: true, value };
  } catch (err) {
    const failure = classifyDbError(err);
    console.error(`[db] ${operation} failed:`, failure.logMessage);
    return { ok: false, failure };
  }
}