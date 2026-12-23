import { config } from "dotenv";
import { resolve } from "node:path";

/**
 * Load env files for CLI tools (drizzle-kit, tsx scripts).
 * Matches Next.js precedence: `.env.local` first, then `.env` — earlier values win on duplicates.
 */
export function loadCliEnv(cwd = process.cwd()): void {
  for (const file of [".env.local", ".env"]) {
    config({ path: resolve(cwd, file) });
  }
}

loadCliEnv();