import { desc, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { priceSnapshots, printings } from "@/db/schema";
import type { cardFinish } from "@/db/schema";
import { normalizePrintingSearchQuery } from "@/lib/printings/search-query";
import { printingSearchTextMatches } from "@/lib/printings/search-query-sql";

type Finish = (typeof cardFinish.enumValues)[number];

export type LatestPriceMap = Map<
  string,
  { eurLow: number | null; eurTrend: number | null }
>;

export async function getLatestPricesForPrintings(
  printingIds: string[],
): Promise<LatestPriceMap> {
  if (printingIds.length === 0) {
    return new Map();
  }

  const db = getDb();
  // Latest row per printing+finish. DISTINCT ON avoids shipping the full
  // Cardmarket history to Coleção and Valor on every navigation.
  const rows = await db
    .selectDistinctOn([priceSnapshots.printingId, priceSnapshots.finish], {
      printingId: priceSnapshots.printingId,
      finish: priceSnapshots.finish,
      eurLow: priceSnapshots.eurLow,
      eurTrend: priceSnapshots.eurTrend,
    })
    .from(priceSnapshots)
    .where(inArray(priceSnapshots.printingId, printingIds))
    .orderBy(
      priceSnapshots.printingId,
      priceSnapshots.finish,
      desc(priceSnapshots.snapshotDate),
    );

  const map: LatestPriceMap = new Map();
  for (const row of rows) {
    map.set(`${row.printingId}:${row.finish}`, {
      eurLow: row.eurLow ? Number(row.eurLow) : null,
      eurTrend: row.eurTrend ? Number(row.eurTrend) : null,
    });
  }
  return map;
}

export function pickPrice(
  prices: LatestPriceMap,
  printingId: string,
  finish: Finish,
): { eurLow: number | null; eurTrend: number | null } {
  return (
    prices.get(`${printingId}:${finish}`) ??
    prices.get(`${printingId}:normal`) ?? { eurLow: null, eurTrend: null }
  );
}

export async function searchPrintings(query: string, limit = 40) {
  const q = normalizePrintingSearchQuery(query);
  if (q.length < 2) {
    return [];
  }
  const db = getDb();
  return db
    .select({
      id: printings.id,
      name: printings.name,
      setCode: printings.setCode,
      setName: printings.setName,
      imgUrl: printings.imgUrl,
      riftboundId: printings.riftboundId,
    })
    .from(printings)
    .where(printingSearchTextMatches(printings.searchText, q))
    .limit(limit);
}