import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { priceSnapshots, printings } from "@/db/schema";
import { refreshAllUserPortfolioSnapshots } from "@/lib/portfolio";
import { fetchBulkCardmarketPrices, fetchBulkCards } from "@/lib/rifthunt";

function catalogFinishesForCard(
  finishes: ("normal" | "foil")[] | null | undefined,
): ("normal" | "foil")[] {
  if (!finishes?.length) {
    return ["normal"];
  }
  return [...new Set(finishes)].sort();
}

function buildSearchText(card: {
  name: string;
  cleanName?: string | null;
  riftboundId: string;
  set: string;
  setName?: string | null;
}) {
  return [
    card.name,
    card.cleanName,
    card.riftboundId,
    card.set,
    card.setName,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

export type SyncResult = {
  printingsUpserted: number;
  priceRowsUpserted: number;
  snapshotDate: string;
};

export async function runCatalogSync(): Promise<SyncResult> {
  const db = getDb();
  const [{ cards }, cardmarket] = await Promise.all([
    fetchBulkCards(),
    fetchBulkCardmarketPrices(),
  ]);

  const snapshotDate = new Date().toISOString().slice(0, 10);
  let printingsUpserted = 0;

  const batchSize = 200;
  for (let i = 0; i < cards.length; i += batchSize) {
    const batch = cards.slice(i, i + batchSize);
    await db
      .insert(printings)
      .values(
        batch.map((card) => ({
          id: card.printing_id,
          game: "riftbound" as const,
          riftboundId: card.riftboundId,
          oracleId: card.oracle_id ?? card.oracleId ?? null,
          name: card.name,
          cleanName: card.cleanName ?? card.name,
          setCode: card.set,
          setName: card.setName ?? card.set,
          collectorNumber: card.num ?? null,
          rarity: card.rarity ?? null,
          cardType: card.type ?? null,
          imgUrl: card.imgUrl ?? null,
          cardmarketId: card.cardmarketId ?? null,
          cardmarketUrl: card.cardmarketUrl ?? null,
          searchText: buildSearchText(card),
          catalogFinishes: catalogFinishesForCard(card.finishes),
          updatedAt: new Date(),
        })),
      )
      .onConflictDoUpdate({
        target: printings.id,
        set: {
          name: sql`excluded.name`,
          cleanName: sql`excluded.clean_name`,
          setCode: sql`excluded.set_code`,
          setName: sql`excluded.set_name`,
          collectorNumber: sql`excluded.collector_number`,
          rarity: sql`excluded.rarity`,
          cardType: sql`excluded.card_type`,
          imgUrl: sql`excluded.img_url`,
          cardmarketId: sql`excluded.cardmarket_id`,
          cardmarketUrl: sql`excluded.cardmarket_url`,
          searchText: sql`excluded.search_text`,
          catalogFinishes: sql`excluded.catalog_finishes`,
          updatedAt: sql`now()`,
        },
      });
    printingsUpserted += batch.length;
  }

  let priceRowsUpserted = 0;
  for (let i = 0; i < cardmarket.prices.length; i += batchSize) {
    const batch = cardmarket.prices.slice(i, i + batchSize);
    const rows = batch.flatMap((p) => {
      const out: {
        printingId: string;
        finish: "normal" | "foil";
        eurLow: string | null;
        eurTrend: string | null;
        snapshotDate: string;
      }[] = [];
      for (const finish of ["normal", "foil"] as const) {
        const data = p.finishes[finish];
        if (data.low == null && data.trend == null) {
          continue;
        }
        out.push({
          printingId: p.printing_id,
          finish,
          eurLow: data.low != null ? String(data.low) : null,
          eurTrend: data.trend != null ? String(data.trend) : null,
          snapshotDate,
        });
      }
      return out;
    });

    if (rows.length === 0) {
      continue;
    }

    await db
      .insert(priceSnapshots)
      .values(
        rows.map((r) => ({
          printingId: r.printingId,
          finish: r.finish,
          eurLow: r.eurLow,
          eurTrend: r.eurTrend,
          snapshotDate: r.snapshotDate,
          source: "rifthunt_cardmarket",
        })),
      )
      .onConflictDoUpdate({
        target: [
          priceSnapshots.printingId,
          priceSnapshots.finish,
          priceSnapshots.snapshotDate,
        ],
        set: {
          eurLow: sql`excluded.eur_low`,
          eurTrend: sql`excluded.eur_trend`,
          source: sql`excluded.source`,
        },
      });
    priceRowsUpserted += rows.length;
  }

  await refreshAllUserPortfolioSnapshots();

  return { printingsUpserted, priceRowsUpserted, snapshotDate };
}