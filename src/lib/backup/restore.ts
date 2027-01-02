import { and, eq, gt } from "drizzle-orm";
import { getDb } from "@/db";
import {
  collectionCostBasis,
  collectionEntries,
  collectionHoldingEvents,
  printings,
  wishlistItems,
} from "@/db/schema";
import { BackupFormatError } from "@/lib/backup/safe-json";
import {
  collectionIdentityKey,
  type BackupCollectionRow,
  type BackupHoldingEvent,
  type CollectionBackup,
} from "@/lib/backup/schema";
import {
  resolveBackupPrinting,
  resolveBackupWishlistRows,
  resolvedCollectionKey,
  type BackupCatalogPrinting,
  type ResolvedCollectionRow,
  type ResolvedWishlistRow,
} from "@/lib/backup/match";
import type { DecklistCatalogPrinting } from "@/lib/decklist/compare";
import { getLatestPricesForPrintings, pickPrice } from "@/lib/pricing";

export type BackupPreview = {
  exportedAt: string;
  currentCollectionLines: number;
  currentCollectionCopies: number;
  currentWishlistLines: number;
  incomingCollectionLines: number;
  incomingCollectionCopies: number;
  incomingWishlistLines: number;
  holdingEvents: number;
  willBaseline: boolean;
  skippedCollection: Array<{
    name: string;
    setCode: string;
    collectorNumber: number | null;
    finish: "normal" | "foil";
  }>;
  skippedWishlist: Array<{ name: string }>;
};

export type PlannedRestore = {
  collection: ResolvedCollectionRow[];
  holdingEvents: Array<BackupHoldingEvent & { printingId: string }>;
  wishlist: ResolvedWishlistRow[];
  preview: BackupPreview;
};

async function loadBackupCatalog(): Promise<{
  printings: BackupCatalogPrinting[];
  wishlistCatalog: DecklistCatalogPrinting[];
}> {
  const db = getDb();
  const rows = await db
    .select({
      id: printings.id,
      riftboundId: printings.riftboundId,
      oracleId: printings.oracleId,
      name: printings.name,
      cleanName: printings.cleanName,
      setCode: printings.setCode,
      collectorNumber: printings.collectorNumber,
      catalogFinishes: printings.catalogFinishes,
    })
    .from(printings)
    .where(eq(printings.game, "riftbound"));

  return {
    printings: rows.map((row) => ({
      id: row.id,
      riftboundId: row.riftboundId,
      oracleId: row.oracleId,
      name: row.name,
      setCode: row.setCode,
      collectorNumber: row.collectorNumber,
      catalogFinishes: row.catalogFinishes,
    })),
    wishlistCatalog: rows.map((row) => ({
      id: row.id,
      oracleId: row.oracleId,
      name: row.name,
      cleanName: row.cleanName,
    })),
  };
}

export function planCollectionRestore(
  backup: CollectionBackup,
  catalog: readonly BackupCatalogPrinting[],
  wishlistCatalog: readonly DecklistCatalogPrinting[],
  current: {
    collectionLines: number;
    collectionCopies: number;
    wishlistLines: number;
  },
): PlannedRestore {
  const collection: ResolvedCollectionRow[] = [];
  const skippedCollection: BackupCollectionRow[] = [];
  const seen = new Set<string>();

  for (const row of backup.collection) {
    const printing = resolveBackupPrinting(catalog, row);
    if (!printing) {
      skippedCollection.push(row);
      continue;
    }
    const key = resolvedCollectionKey({ printingId: printing.id, finish: row.finish });
    if (seen.has(key)) {
      throw new BackupFormatError("A cópia aponta duas vezes para a mesma carta.");
    }
    seen.add(key);
    collection.push({ ...row, printingId: printing.id });
  }

  if (backup.collection.length > 0 && collection.length === 0) {
    throw new BackupFormatError(
      "Nenhuma carta desta cópia existe no catálogo actual. A coleção não foi alterada.",
    );
  }

  const resolvedKeys = new Set(collection.map((row) => collectionIdentityKey(row)));
  const holdingEvents: Array<BackupHoldingEvent & { printingId: string }> = [];
  if (backup.holdingEvents.length > 0) {
    for (const event of backup.holdingEvents) {
      if (!resolvedKeys.has(collectionIdentityKey(event))) {
        continue;
      }
      const printing = resolveBackupPrinting(catalog, event);
      if (!printing) {
        continue;
      }
      holdingEvents.push({ ...event, printingId: printing.id });
    }
    assertResolvedEventsReconcile(collection, holdingEvents);
  }

  const wishlistPlan = resolveBackupWishlistRows(wishlistCatalog, backup.wishlist);

  return {
    collection,
    holdingEvents,
    wishlist: wishlistPlan.resolved,
    preview: {
      exportedAt: backup.exportedAt,
      currentCollectionLines: current.collectionLines,
      currentCollectionCopies: current.collectionCopies,
      currentWishlistLines: current.wishlistLines,
      incomingCollectionLines: collection.length,
      incomingCollectionCopies: collection.reduce((sum, row) => sum + row.quantity, 0),
      incomingWishlistLines: wishlistPlan.resolved.length,
      holdingEvents: holdingEvents.length,
      willBaseline: backup.holdingEvents.length === 0 && collection.length > 0,
      skippedCollection: skippedCollection.slice(0, 20).map((row) => ({
        name: row.name,
        setCode: row.setCode,
        collectorNumber: row.collectorNumber,
        finish: row.finish,
      })),
      skippedWishlist: wishlistPlan.skipped.slice(0, 20).map((row) => ({ name: row.name })),
    },
  };
}

function assertResolvedEventsReconcile(
  collection: readonly ResolvedCollectionRow[],
  events: Array<BackupHoldingEvent & { printingId: string }>,
): void {
  const quantities = new Map<string, number>();
  const ordered = [...events].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  for (const event of ordered) {
    const key = resolvedCollectionKey(event);
    const current = quantities.get(key) ?? 0;
    if (event.kind === "remove") {
      if (current < event.quantity) {
        throw new BackupFormatError("O histórico da cópia está inconsistente.");
      }
      quantities.set(key, current - event.quantity);
      continue;
    }
    quantities.set(key, current + event.quantity);
  }
  const expected = new Map(
    collection.map((row) => [resolvedCollectionKey(row), row.quantity]),
  );
  const keys = new Set([...quantities.keys(), ...expected.keys()]);
  for (const key of keys) {
    if ((quantities.get(key) ?? 0) !== (expected.get(key) ?? 0)) {
      throw new BackupFormatError("O histórico da cópia não coincide com as quantidades.");
    }
  }
}

export async function loadRestoreContext(userId: string) {
  const catalog = await loadBackupCatalog();
  const db = getDb();
  const collectionRows = await db
    .select({ quantity: collectionEntries.quantity })
    .from(collectionEntries)
    .where(and(eq(collectionEntries.userId, userId), gt(collectionEntries.quantity, 0)));
  const wishlistRows = await db
    .select({ id: wishlistItems.id })
    .from(wishlistItems)
    .where(eq(wishlistItems.userId, userId));

  return {
    catalog,
    current: {
      collectionLines: collectionRows.length,
      collectionCopies: collectionRows.reduce((sum, row) => sum + row.quantity, 0),
      wishlistLines: wishlistRows.length,
    },
  };
}

export async function replaceCollectionFromBackup(
  userId: string,
  plan: PlannedRestore,
): Promise<void> {
  const prices =
    plan.holdingEvents.length === 0 && plan.collection.length > 0
      ? await getLatestPricesForPrintings([
          ...new Set(plan.collection.map((row) => row.printingId)),
        ])
      : null;

  const db = getDb();
  await db.transaction(async (tx) => {
    await tx
      .select({ id: collectionEntries.id })
      .from(collectionEntries)
      .where(eq(collectionEntries.userId, userId))
      .for("update");

    await tx
      .delete(collectionHoldingEvents)
      .where(eq(collectionHoldingEvents.userId, userId));
    await tx.delete(collectionEntries).where(eq(collectionEntries.userId, userId));
    await tx.delete(wishlistItems).where(eq(wishlistItems.userId, userId));
    await tx.delete(collectionCostBasis).where(eq(collectionCostBasis.userId, userId));

    if (plan.collection.length > 0) {
      await tx.insert(collectionEntries).values(
        plan.collection.map((row) => ({
          userId,
          printingId: row.printingId,
          finish: row.finish,
          quantity: row.quantity,
        })),
      );
    }

    if (plan.holdingEvents.length > 0) {
      await tx.insert(collectionHoldingEvents).values(
        plan.holdingEvents.map((event) => ({
          userId,
          printingId: event.printingId,
          finish: event.finish,
          kind: event.kind,
          quantity: event.quantity,
          eurTrend: event.eurTrend,
          occurredAt: new Date(event.occurredAt),
        })),
      );
    } else if (plan.collection.length > 0) {
      await tx.insert(collectionHoldingEvents).values(
        plan.collection.map((row) => ({
          userId,
          printingId: row.printingId,
          finish: row.finish,
          kind: "baseline" as const,
          quantity: row.quantity,
          eurTrend:
            prices == null
              ? null
              : trendText(pickPrice(prices, row.printingId, row.finish).eurTrend),
        })),
      );
    }

    await tx.insert(collectionCostBasis).values({ userId });

    if (plan.wishlist.length > 0) {
      await tx.insert(wishlistItems).values(
        plan.wishlist.map((row) => ({
          userId,
          identityKey: row.identityKey,
          oracleId: row.oracleId,
          nameKey: row.nameKey,
          name: row.name,
          quantity: row.quantity,
        })),
      );
    }
  });
}

function trendText(value: number | null): string | null {
  return value == null ? null : value.toFixed(4);
}
