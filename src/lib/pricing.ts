import { desc, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { priceSnapshots, printings } from "@/db/schema";
import type { cardFinish } from "@/db/schema";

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
  const rows = await db
    .select({
      printingId: priceSnapshots.printingId,
      finish: priceSnapshots.finish,
      eurLow: priceSnapshots.eurLow,
      eurTrend: priceSnapshots.eurTrend,
      snapshotDate: priceSnapshots.snapshotDate,
    })
    .from(priceSnapshots)
    .where(inArray(priceSnapshots.printingId, printingIds))
    .orderBy(desc(priceSnapshots.snapshotDate));

  const map: LatestPriceMap = new Map();
  for (const row of rows) {
    const key = `${row.printingId}:${row.finish}`;
    if (map.has(key)) {
      continue;
    }
    map.set(key, {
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
  const q = query.trim().toLowerCase();
  if (!q) {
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
    .where(sql`${printings.searchText} ILIKE ${`%${q}%`}`)
    .limit(limit);
}