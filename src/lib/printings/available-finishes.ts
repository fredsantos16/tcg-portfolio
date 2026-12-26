import { and, eq, inArray, isNotNull, or, sql } from "drizzle-orm";
import type { getDb } from "@/db";
import { priceSnapshots, printings } from "@/db/schema";

export type CardFinishOption = "normal" | "foil";

function sortFinishes(finishes: Iterable<CardFinishOption>): CardFinishOption[] {
  return [...new Set(finishes)].sort() as CardFinishOption[];
}

/** Acabamentos com preço Cardmarket no snapshot mais recente de cada impressão. */
export async function getPricedFinishesByPrintingId(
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
    out[id] = sortFinishes(finishes);
  }
  return out;
}

/**
 * Acabamentos do produto (RiftHunt bulk/cards). Devolve `null` quando a coluna
 * ainda não foi preenchida pelo sync.
 */
export async function getCatalogFinishesByPrintingId(
  db: ReturnType<typeof getDb>,
  printingIds: string[],
): Promise<Record<string, CardFinishOption[] | null>> {
  const unique = [...new Set(printingIds.filter(Boolean))];
  const out: Record<string, CardFinishOption[] | null> = {};
  for (const id of unique) {
    out[id] = null;
  }
  if (unique.length === 0) {
    return out;
  }

  const rows = await db
    .select({
      id: printings.id,
      catalogFinishes: printings.catalogFinishes,
    })
    .from(printings)
    .where(inArray(printings.id, unique));

  for (const row of rows) {
    if (row.catalogFinishes?.length) {
      out[row.id] = sortFinishes(row.catalogFinishes);
    }
  }
  return out;
}

/** Opções no scan: catálogo; antes do sync, fallback aos preços recentes. */
export async function getScanFinishesByPrintingId(
  db: ReturnType<typeof getDb>,
  printingIds: string[],
): Promise<Record<string, CardFinishOption[]>> {
  const unique = [...new Set(printingIds.filter(Boolean))];
  const catalog = await getCatalogFinishesByPrintingId(db, unique);
  const nullCatalogIds = unique.filter((id) => catalog[id] == null);
  const priced =
    nullCatalogIds.length > 0
      ? await getPricedFinishesByPrintingId(db, nullCatalogIds)
      : {};

  const out: Record<string, CardFinishOption[]> = {};
  for (const id of unique) {
    out[id] = catalog[id] ?? priced[id] ?? ["normal"];
  }
  return out;
}

export async function getAvailableFinishesByPrintingId(
  db: ReturnType<typeof getDb>,
  printingIds: string[],
): Promise<Record<string, CardFinishOption[]>> {
  return getScanFinishesByPrintingId(db, printingIds);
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
  if (finishes?.includes("foil") && !finishes.includes("normal")) {
    return "foil";
  }
  if (finishes?.includes("normal")) {
    return "normal";
  }
  if (finishes?.includes("foil")) {
    return "foil";
  }
  return "normal";
}