import { z } from "zod";

/** Variáveis ausentes ou `KEY=` no .env contam como não definidas. */
function emptyEnvToUndefined(value: unknown): unknown {
  if (typeof value !== "string") {
    return value;
  }
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

const optionalNonEmpty = z.preprocess(
  emptyEnvToUndefined,
  z.string().min(1).optional(),
);

const optionalUrl = z.preprocess(
  emptyEnvToUndefined,
  z.string().url().optional(),
);

const serverSchema = z.object({
  DATABASE_URL: optionalNonEmpty,
  NEXT_PUBLIC_SUPABASE_URL: optionalUrl,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: optionalNonEmpty,
  SUPABASE_SERVICE_ROLE_KEY: optionalNonEmpty,
  SYNC_SECRET: optionalNonEmpty,
  OPENAI_API_KEY: optionalNonEmpty,
});

export type ServerEnv = z.infer<typeof serverSchema>;

export function getServerEnv(): ServerEnv {
  return serverSchema.parse(process.env);
}

export function requireEnv(name: keyof ServerEnv): string {
  const env = getServerEnv();
  const value = env[name];
  if (!value) {
    throw new Error(`${name} is not configured`);
  }
  return value;
}