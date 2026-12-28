import { and, asc, eq, gt } from "drizzle-orm";
import { getDb } from "@/db";
import {
  collectionCostBasis,
  collectionEntries,
  collectionHoldingEvents,
  printings,
} from "@/db/schema";
import type { HoldingEvent } from "@/lib/collection-performance";
import type { GameSlug } from "@/lib/games";
import { getLatestPricesForPrintings, pickPrice } from "@/lib/pricing";
import type { CardFinishOption } from "@/lib/printings/available-finishes";

function trendText(value: number | null): string | null {
  return value == null ? null : value.toFixed(4);
}

function utcDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

/**
 * Na primeira vez, as cópias que já estavam na coleção ficam com o trend
 * deste momento. O desempenho delas começa em zero.
 */
export async function ensureCollectionCostBasis(userId: string): Promise<void> {
  const db = getDb();
  const [existing] = await db
    .select({ userId: collectionCostBasis.userId })
    .from(collectionCostBasis)
    .where(eq(collectionCostBasis.userId, userId))
    .limit(1);
  if (existing) return;

  const entries = await db
    .select({
      printingId: collectionEntries.printingId,
      finish: collectionEntries.finish,
      quantity: collectionEntries.quantity,
    })
    .from(collectionEntries)
    .where(
      and(eq(collectionEntries.userId, userId), gt(collectionEntries.quantity, 0)),
    );

  const prices = await getLatestPricesForPrintings([
    ...new Set(entries.map((entry) => entry.printingId)),
  ]);

  await db.transaction(async (tx) => {
    const inserted = await tx
      .insert(collectionCostBasis)
      .values({ userId })
      .onConflictDoNothing()
      .returning({ userId: collectionCostBasis.userId });
    if (inserted.length === 0 || entries.length === 0) return;

    await tx.insert(collectionHoldingEvents).values(
      entries.map((entry) => ({
        userId,
        printingId: entry.printingId,
        finish: entry.finish,
        kind: "baseline" as const,
        quantity: entry.quantity,
        eurTrend: trendText(pickPrice(prices, entry.printingId, entry.finish).eurTrend),
      })),
    );
  });
}

export async function setCollectionQuantity(input: {
  userId: string;
  printingId: string;
  finish: CardFinishOption;
  quantity: number;
}): Promise<void> {
  await ensureCollectionCostBasis(input.userId);

  const prices = await getLatestPricesForPrintings([input.printingId]);
  const eurTrend = pickPrice(prices, input.printingId, input.finish).eurTrend;
  const db = getDb();

  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ quantity: collectionEntries.quantity })
      .from(collectionEntries)
      .where(
        and(
          eq(collectionEntries.userId, input.userId),
          eq(collectionEntries.printingId, input.printingId),
          eq(collectionEntries.finish, input.finish),
        ),
      )
      .for("update")
      .limit(1);

    const previous = existing?.quantity ?? 0;
    const next = input.quantity;

    if (next === 0) {
      await tx
        .delete(collectionEntries)
        .where(
          and(
            eq(collectionEntries.userId, input.userId),
            eq(collectionEntries.printingId, input.printingId),
            eq(collectionEntries.finish, input.finish),
          ),
        );
    } else {
      await tx
        .insert(collectionEntries)
        .values({
          userId: input.userId,
          printingId: input.printingId,
          finish: input.finish,
          quantity: next,
        })
        .onConflictDoUpdate({
          target: [
            collectionEntries.userId,
            collectionEntries.printingId,
            collectionEntries.finish,
          ],
          set: { quantity: next, updatedAt: new Date() },
        });
    }

    const delta = next - previous;
    if (delta === 0) return;

    await tx.insert(collectionHoldingEvents).values({
      userId: input.userId,
      printingId: input.printingId,
      finish: input.finish,
      kind: delta > 0 ? "add" : "remove",
      quantity: Math.abs(delta),
      eurTrend: delta > 0 ? trendText(eurTrend) : null,
    });
  });
}

export async function addCollectionCopies(input: {
  userId: string;
  printingId: string;
  finish: CardFinishOption;
  quantity: number;
}): Promise<void> {
  await ensureCollectionCostBasis(input.userId);

  const prices = await getLatestPricesForPrintings([input.printingId]);
  const eurTrend = pickPrice(prices, input.printingId, input.finish).eurTrend;
  const db = getDb();

  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ quantity: collectionEntries.quantity })
      .from(collectionEntries)
      .where(
        and(
          eq(collectionEntries.userId, input.userId),
          eq(collectionEntries.printingId, input.printingId),
          eq(collectionEntries.finish, input.finish),
        ),
      )
      .for("update")
      .limit(1);

    const next = (existing?.quantity ?? 0) + input.quantity;
    await tx
      .insert(collectionEntries)
      .values({
        userId: input.userId,
        printingId: input.printingId,
        finish: input.finish,
        quantity: next,
      })
      .onConflictDoUpdate({
        target: [
          collectionEntries.userId,
          collectionEntries.printingId,
          collectionEntries.finish,
        ],
        set: { quantity: next, updatedAt: new Date() },
      });

    await tx.insert(collectionHoldingEvents).values({
      userId: input.userId,
      printingId: input.printingId,
      finish: input.finish,
      kind: "add",
      quantity: input.quantity,
      eurTrend: trendText(eurTrend),
    });
  });
}

export async function getHoldingEvents(userId: string): Promise<HoldingEvent[]> {
  const db = getDb();
  const rows = await db
    .select({
      id: collectionHoldingEvents.id,
      printingId: collectionHoldingEvents.printingId,
      game: printings.game,
      finish: collectionHoldingEvents.finish,
      kind: collectionHoldingEvents.kind,
      quantity: collectionHoldingEvents.quantity,
      eurTrend: collectionHoldingEvents.eurTrend,
      occurredAt: collectionHoldingEvents.occurredAt,
    })
    .from(collectionHoldingEvents)
    .innerJoin(printings, eq(printings.id, collectionHoldingEvents.printingId))
    .where(eq(collectionHoldingEvents.userId, userId))
    .orderBy(asc(collectionHoldingEvents.occurredAt), asc(collectionHoldingEvents.id));

  return rows.map((row) => ({
    id: row.id,
    printingId: row.printingId,
    game: row.game as GameSlug,
    finish: row.finish,
    kind: row.kind,
    quantity: row.quantity,
    eurTrend: row.eurTrend != null ? Number(row.eurTrend) : null,
    occurredAt: row.occurredAt.toISOString(),
    occurredOn: utcDate(row.occurredAt),
  }));
}
