import "dotenv/config";
import { randomBytes } from "node:crypto";
import { getDb } from "../src/db";
import { invites } from "../src/db/schema";

function makeCode(): string {
  return randomBytes(4).toString("hex").toUpperCase();
}

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL is required");
    process.exit(1);
  }

  const code = process.argv[2]?.toUpperCase() ?? makeCode();
  const maxUses = Number(process.argv[3] ?? "5");
  const note = process.argv[4] ?? "seed";

  const db = getDb();
  await db.insert(invites).values({
    code,
    maxUses,
    note,
  });

  console.log(`Invite created: ${code} (max uses: ${maxUses})`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});