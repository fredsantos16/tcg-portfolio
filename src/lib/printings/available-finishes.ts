import { inArray } from "drizzle-orm";
import type { getDb } from "@/db";
import { priceSnapshots } from "@/db/schema";

export type CardFinishOption = "normal" | "foil";

/** Acabamentos com pelo menos um preço no catálogo (normalmente ambos). */
export async function getAvailableFinishesByPrintingId(
  db: ReturnType<typeof getDb>,
  printingIds: string[],
): Promise<Record<string, CardFinishOption[]>> {
  const unique = [...new Set(printingIds.filter(Boolean))];
  const out: Record<string, CardFinishOption[]> = {};
  for (const id of unique) {
    out[id] = ["normal"];
  }
  if (unique.length === 0) {
    return out;
  }

  const rows = await db
    .selectDistinct({
      printingId: priceSnapshots.printingId,
      finish: priceSnapshots.finish,
    })
    .from(priceSnapshots)
    .where(inArray(priceSnapshots.printingId, unique));

  const grouped = new Map<string, Set<CardFinishOption>>();
  for (const row of rows) {
    const set = grouped.get(row.printingId) ?? new Set<CardFinishOption>();
    set.add(row.finish);
    grouped.set(row.printingId, set);
  }

  for (const id of unique) {
    const finishes = grouped.get(id);
    if (!finishes || finishes.size === 0) {
      continue;
    }
    const sorted = [...finishes].sort() as CardFinishOption[];
    out[id] = sorted;
  }
  return out;
}

export function hasNormalAndFoil(finishes: CardFinishOption[] | undefined): boolean {
  return Boolean(
    finishes?.includes("normal") && finishes?.includes("foil"),
  );
}