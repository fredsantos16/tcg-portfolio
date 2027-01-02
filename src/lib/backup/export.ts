import { and, asc, eq, gt } from "drizzle-orm";
import { getDb } from "@/db";
import {
  collectionEntries,
  collectionHoldingEvents,
  printings,
  wishlistItems,
} from "@/db/schema";
import { BACKUP_FORMAT, BACKUP_VERSION } from "@/lib/backup/limits";
import type { CollectionBackup } from "@/lib/backup/schema";

function exportTrend(value: string | null): string | null {
  if (value == null) {
    return null;
  }
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) {
    return null;
  }
  return amount.toFixed(4);
}

/**
 * Lê a coleção, o histórico de cópias e a Wishlist em série.
 * Na Vercel há uma ligação Postgres de cada vez.
 * O ficheiro não leva id de utilizador, email nem códigos de amigo.
 */
export async function buildCollectionBackup(userId: string): Promise<CollectionBackup> {
  const db = getDb();
  const collectionRows = await db
    .select({
      riftboundId: printings.riftboundId,
      oracleId: printings.oracleId,
      name: printings.name,
      setCode: printings.setCode,
      collectorNumber: printings.collectorNumber,
      finish: collectionEntries.finish,
      quantity: collectionEntries.quantity,
    })
    .from(collectionEntries)
    .innerJoin(printings, eq(printings.id, collectionEntries.printingId))
    .where(
      and(
        eq(collectionEntries.userId, userId),
        eq(printings.game, "riftbound"),
        gt(collectionEntries.quantity, 0),
      ),
    )
    .orderBy(asc(printings.setCode), asc(printings.collectorNumber), asc(printings.name));

  const holdingRows = await db
    .select({
      riftboundId: printings.riftboundId,
      oracleId: printings.oracleId,
      name: printings.name,
      setCode: printings.setCode,
      collectorNumber: printings.collectorNumber,
      finish: collectionHoldingEvents.finish,
      kind: collectionHoldingEvents.kind,
      quantity: collectionHoldingEvents.quantity,
      eurTrend: collectionHoldingEvents.eurTrend,
      occurredAt: collectionHoldingEvents.occurredAt,
    })
    .from(collectionHoldingEvents)
    .innerJoin(printings, eq(printings.id, collectionHoldingEvents.printingId))
    .where(
      and(
        eq(collectionHoldingEvents.userId, userId),
        eq(printings.game, "riftbound"),
      ),
    )
    .orderBy(asc(collectionHoldingEvents.occurredAt), asc(collectionHoldingEvents.id));

  const wishlistRows = await db
    .select({
      oracleId: wishlistItems.oracleId,
      name: wishlistItems.name,
      quantity: wishlistItems.quantity,
    })
    .from(wishlistItems)
    .where(eq(wishlistItems.userId, userId))
    .orderBy(asc(wishlistItems.name));

  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    game: "riftbound",
    collection: collectionRows.map((row) => ({
      riftboundId: row.riftboundId,
      oracleId: row.oracleId,
      name: row.name,
      setCode: row.setCode,
      collectorNumber: row.collectorNumber,
      finish: row.finish,
      quantity: row.quantity,
    })),
    holdingEvents: holdingRows.map((row) => ({
      riftboundId: row.riftboundId,
      oracleId: row.oracleId,
      name: row.name,
      setCode: row.setCode,
      collectorNumber: row.collectorNumber,
      finish: row.finish,
      kind: row.kind,
      quantity: row.quantity,
      eurTrend: row.kind === "remove" ? null : exportTrend(row.eurTrend),
      occurredAt: row.occurredAt.toISOString(),
    })),
    wishlist: wishlistRows.map((row) => ({
      oracleId: row.oracleId,
      name: row.name,
      quantity: row.quantity,
    })),
  };
}
