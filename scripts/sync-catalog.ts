import "dotenv/config";
import { runCatalogSync } from "../src/lib/sync/run-catalog-sync";

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL is required");
    process.exit(1);
  }

  try {
    const result = await runCatalogSync();
    console.log("Catalog sync complete:", result);
  } catch (error) {
    console.error("Catalog sync failed:", error);
    process.exit(1);
  }
}

main();