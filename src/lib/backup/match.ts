import type { BackupCardIdentity, BackupWishlistRow } from "@/lib/backup/schema";
import { collectionIdentityKey } from "@/lib/backup/schema";
import {
  buildDecklistCatalogIndex,
  type DecklistCatalogPrinting,
} from "@/lib/decklist/compare";
import {
  matchWishlistNameInIndex,
  WISHLIST_QUANTITY_MAX,
} from "@/lib/wishlist/match";

export type BackupCatalogPrinting = {
  id: string;
  riftboundId: string;
  oracleId: string | null;
  name: string;
  setCode: string;
  collectorNumber: number | null;
  catalogFinishes: Array<"normal" | "foil"> | null;
};

export type ResolvedCollectionRow = BackupCardIdentity & {
  printingId: string;
  quantity: number;
};

export type ResolvedWishlistRow = {
  identityKey: string;
  oracleId: string | null;
  nameKey: string;
  name: string;
  quantity: number;
};

export function resolveBackupPrinting(
  catalog: readonly BackupCatalogPrinting[],
  row: BackupCardIdentity,
): BackupCatalogPrinting | null {
  const matches = catalog.filter(
    (printing) =>
      printing.riftboundId === row.riftboundId &&
      printing.setCode === row.setCode &&
      (printing.collectorNumber ?? null) === (row.collectorNumber ?? null) &&
      printing.name === row.name,
  );
  if (matches.length !== 1) {
    return null;
  }
  const printing = matches[0];
  if (!printing) {
    return null;
  }
  if (
    printing.catalogFinishes &&
    printing.catalogFinishes.length > 0 &&
    !printing.catalogFinishes.includes(row.finish)
  ) {
    return null;
  }
  return printing;
}

export function resolveBackupWishlistRow(
  catalog: readonly DecklistCatalogPrinting[],
  row: BackupWishlistRow,
): ResolvedWishlistRow | null {
  return resolveBackupWishlistRows(catalog, [row]).resolved[0] ?? null;
}

export function resolveBackupWishlistRows(
  catalog: readonly DecklistCatalogPrinting[],
  rows: readonly BackupWishlistRow[],
): { resolved: ResolvedWishlistRow[]; skipped: BackupWishlistRow[] } {
  const index = buildDecklistCatalogIndex(catalog);
  const merged = new Map<string, ResolvedWishlistRow>();
  const skipped: BackupWishlistRow[] = [];

  for (const row of rows) {
    const matched = matchWishlistIdentity(index, catalog, row);
    if (!matched) {
      skipped.push(row);
      continue;
    }
    const current = merged.get(matched.identityKey);
    if (!current) {
      merged.set(matched.identityKey, { ...matched, quantity: row.quantity });
      continue;
    }
    merged.set(matched.identityKey, {
      ...current,
      quantity: Math.min(WISHLIST_QUANTITY_MAX, current.quantity + row.quantity),
    });
  }

  return { resolved: [...merged.values()], skipped };
}

function matchWishlistIdentity(
  index: ReturnType<typeof buildDecklistCatalogIndex>,
  catalog: readonly DecklistCatalogPrinting[],
  row: BackupWishlistRow,
): Omit<ResolvedWishlistRow, "quantity"> | null {
  if (row.oracleId) {
    const byOracle = catalog.find((printing) => printing.oracleId === row.oracleId);
    if (byOracle) {
      const matched = matchWishlistNameInIndex(index, byOracle.name);
      if (matched) {
        return matched;
      }
    }
  }
  return matchWishlistNameInIndex(index, row.name);
}

export function resolvedCollectionKey(row: {
  printingId: string;
  finish: "normal" | "foil";
}): string {
  return `${row.printingId}|${row.finish}`;
}

export { collectionIdentityKey };
