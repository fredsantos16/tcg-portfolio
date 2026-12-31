import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { collectionEntries, printings } from "@/db/schema";
import {
  compareDecklist,
  matchedPrintingIds,
  type DecklistCompareResult,
} from "@/lib/decklist/compare";
import { parseDecklist } from "@/lib/decklist/parse";
import { getLatestPricesForPrintings } from "@/lib/pricing";

/**
 * Compara a lista com o catálogo e a coleção. Na Vercel há uma ligação
 * Postgres: as leituras correm em série, nunca em paralelo.
 */
export async function verifyDecklistForUser(
  userId: string,
  decklist: string,
): Promise<DecklistCompareResult> {
  const parsed = parseDecklist(decklist);
  const db = getDb();

  const catalog = await db
    .select({
      id: printings.id,
      oracleId: printings.oracleId,
      name: printings.name,
      cleanName: printings.cleanName,
    })
    .from(printings)
    .where(eq(printings.game, "riftbound"));

  const holdings = await db
    .select({
      printingId: collectionEntries.printingId,
      quantity: collectionEntries.quantity,
    })
    .from(collectionEntries)
    .where(eq(collectionEntries.userId, userId));

  const printingIds = matchedPrintingIds(parsed, catalog);
  const prices = await getLatestPricesForPrintings(printingIds);

  return compareDecklist({ parsed, catalog, holdings, prices });
}
