import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import {
  describeDatabaseUrl,
  hostFromDatabaseUrl,
  postgresOptionsForServerless,
} from "@/db/connection-options";
import * as schema from "./schema";

let client: ReturnType<typeof postgres> | undefined;
let database: PostgresJsDatabase<typeof schema> | undefined;

function warnIfLikelyWrongPooler(connectionString: string) {
  const host = hostFromDatabaseUrl(connectionString);
  const onVercel = Boolean(process.env.VERCEL);
  if (!onVercel || !host?.includes("supabase")) {
    return;
  }
  const usesSessionPooler = connectionString.includes(":5432");
  const missingPgbouncer =
    !connectionString.includes("pgbouncer=true") &&
    connectionString.includes("pooler.supabase.com");
  if (usesSessionPooler && host.includes("pooler")) {
    console.warn(
      "[db] DATABASE_URL uses port 5432 on a Supabase pooler host — prefer Transaction pooler :6543 with ?pgbouncer=true for Vercel.",
    );
  }
  if (missingPgbouncer) {
    console.warn(
      "[db] Supabase pooler URL missing ?pgbouncer=true — Drizzle on serverless needs Transaction mode.",
    );
  }
}

export function getDb(): PostgresJsDatabase<typeof schema> {
  if (database) {
    return database;
  }
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set");
  }
  warnIfLikelyWrongPooler(connectionString);
  const options = postgresOptionsForServerless(connectionString);
  try {
    client = postgres(connectionString, options);
  } catch (err) {
    console.error(
      "[db] postgres client init failed for",
      describeDatabaseUrl(connectionString),
      err,
    );
    throw err;
  }
  database = drizzle(client, { schema });
  return database;
}