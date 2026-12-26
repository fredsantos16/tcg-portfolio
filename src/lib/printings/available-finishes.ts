import { and, eq, inArray, isNotNull, or, sql } from "drizzle-orm";
import type { getDb } from "@/db";
import { priceSnapshots } from "@/db/schema";

export type CardFinishOption = "normal" | "foil";

function hasPrice(row: { eurLow: string | null; eurTrend: string | null }): boolean {
  return row.eurLow != null || row.eurTrend != null;
}

/** Acabamentos com preço Cardmarket no snapshot mais recente de cada impressão. */
export async function getAvailableFinishesByPrintingId(
  db: ReturnType<typeof getDb>,
  printingIds: string[],
): Promise<Record<string, CardFinishOption[]>> {
  const unique = [...new Set(printingIds.filter(Boolean))];
  const out: Record<string, CardFinishOption[]> = {};
  for (const id of unique) {
    out[id] = [];
  }
  if (unique.length === 0) {
    return out;
  }

  const latestDates = await db
    .select({
      printingId: priceSnapshots.printingId,
      snapshotDate: sql<string>`max(${priceSnapshots.snapshotDate})`.as("snapshot_date"),
    })
    .from(priceSnapshots)
    .where(inArray(priceSnapshots.printingId, unique))
    .groupBy(priceSnapshots.printingId);

  if (latestDates.length === 0) {
    for (const id of unique) {
      out[id] = ["normal"];
    }
    return out;
  }

  const conditions = latestDates.map((row) =>
    and(
      eq(priceSnapshots.printingId, row.printingId),
      eq(priceSnapshots.snapshotDate, row.snapshotDate),
      or(isNotNull(priceSnapshots.eurLow), isNotNull(priceSnapshots.eurTrend)),
    ),
  );

  const rows = await db
    .selectDistinct({
      printingId: priceSnapshots.printingId,
      finish: priceSnapshots.finish,
    })
    .from(priceSnapshots)
    .where(or(...conditions));

  const grouped = new Map<string, Set<CardFinishOption>>();
  for (const row of rows) {
    const set = grouped.get(row.printingId) ?? new Set<CardFinishOption>();
    set.add(row.finish);
    grouped.set(row.printingId, set);
  }

  for (const id of unique) {
    const finishes = grouped.get(id);
    if (!finishes || finishes.size === 0) {
      out[id] = ["normal"];
      continue;
    }
    out[id] = [...finishes].sort() as CardFinishOption[];
  }
  return out;
}

export function hasNormalAndFoil(finishes: CardFinishOption[] | undefined): boolean {
  return Boolean(
    finishes?.includes("normal") && finishes?.includes("foil"),
  );
}

export function defaultFinishFor(
  finishes: CardFinishOption[] | undefined,
): CardFinishOption {
  if (finishes?.length === 1) {
    return finishes[0]!;
  }
  if (finishes?.includes("normal")) {
    return "normal";
  }
  if (finishes?.includes("foil")) {
    return "foil";
  }
  return "normal";
}