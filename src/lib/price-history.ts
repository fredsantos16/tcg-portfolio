import { and, asc, gte, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { priceSnapshots } from "@/db/schema";
import {
  getScanFinishesByPrintingId,
  type CardFinishOption,
} from "@/lib/printings/available-finishes";
import type {
  FinishPriceHistory,
  HoldingPricePoint,
  PriceHistoryPoint,
} from "@/lib/price-history-math";

export type {
  FinishPriceHistory,
  HoldingPricePoint,
  PriceHistoryPoint,
  ValuedHolding,
} from "@/lib/price-history-math";
export {
  collectionUsesSingleGame,
  reconstructHoldingsHistory,
} from "@/lib/price-history-math";

function daysAgoIso(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

export async function getPriceHistoryForPrinting(
  printingId: string,
  limitDays = 90,
): Promise<FinishPriceHistory[]> {
  const db = getDb();
  const rows = await db
    .select({
      finish: priceSnapshots.finish,
      snapshotDate: priceSnapshots.snapshotDate,
      eurTrend: priceSnapshots.eurTrend,
    })
    .from(priceSnapshots)
    .where(
      and(
        inArray(priceSnapshots.printingId, [printingId]),
        gte(priceSnapshots.snapshotDate, daysAgoIso(limitDays)),
      ),
    )
    .orderBy(asc(priceSnapshots.snapshotDate));

  const byFinish = new Map<CardFinishOption, PriceHistoryPoint[]>();
  for (const row of rows) {
    const points = byFinish.get(row.finish) ?? [];
    points.push({
      date: String(row.snapshotDate),
      eurTrend: row.eurTrend != null ? Number(row.eurTrend) : null,
    });
    byFinish.set(row.finish, points);
  }

  const series = (["normal", "foil"] as const)
    .filter((finish) => byFinish.has(finish))
    .map((finish) => ({ finish, points: byFinish.get(finish)! }));

  // A Cardmarket pode trazer preço «normal» em cartas só-foil. O gráfico
  // segue os acabamentos reais do catálogo, como o scan.
  const finishes = await getScanFinishesByPrintingId(db, [printingId]);
  const allowed = new Set(finishes[printingId] ?? []);
  if (allowed.size === 0) {
    return series;
  }
  return series.filter((entry) => allowed.has(entry.finish));
}

export async function getPriceHistoryForPrintings(
  printingIds: string[],
  limitDays = 90,
): Promise<HoldingPricePoint[]> {
  const unique = [...new Set(printingIds.filter(Boolean))];
  if (unique.length === 0) {
    return [];
  }

  const db = getDb();
  const rows = await db
    .select({
      printingId: priceSnapshots.printingId,
      finish: priceSnapshots.finish,
      snapshotDate: priceSnapshots.snapshotDate,
      eurTrend: priceSnapshots.eurTrend,
    })
    .from(priceSnapshots)
    .where(
      and(
        inArray(priceSnapshots.printingId, unique),
        gte(priceSnapshots.snapshotDate, daysAgoIso(limitDays)),
      ),
    )
    .orderBy(asc(priceSnapshots.snapshotDate));

  return rows.map((row) => ({
    printingId: row.printingId,
    finish: row.finish,
    date: String(row.snapshotDate),
    eurTrend: row.eurTrend != null ? Number(row.eurTrend) : null,
  }));
}
