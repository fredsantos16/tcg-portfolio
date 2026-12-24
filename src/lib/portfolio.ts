import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { collectionEntries, userPortfolioSnapshots } from "@/db/schema";
import { summarizeCollection } from "@/lib/collection-summary";
import { getLatestPricesForPrintings, pickPrice } from "@/lib/pricing";

export async function getPortfolioValuation(userId: string) {
  const db = getDb();
  const holdings = await db
    .select()
    .from(collectionEntries)
    .where(eq(collectionEntries.userId, userId));

  const printingIds = [...new Set(holdings.map((h) => h.printingId))];
  const prices = await getLatestPricesForPrintings(printingIds);

  const totals = summarizeCollection(
    holdings.map((row) => ({
      quantity: row.quantity,
      ...pickPrice(prices, row.printingId, row.finish),
    })),
  );
  return { totals, prices };
}

export async function upsertTodayPortfolioSnapshot(userId: string) {
  const { totals, prices } = await getPortfolioValuation(userId);
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);

  await db
    .insert(userPortfolioSnapshots)
    .values({
      userId,
      snapshotDate: today,
      totalEurLow: totals.totalEurLow.toFixed(2),
      totalEurTrend: totals.totalEurTrend.toFixed(2),
    })
    .onConflictDoUpdate({
      target: [
        userPortfolioSnapshots.userId,
        userPortfolioSnapshots.snapshotDate,
      ],
      set: {
        totalEurLow: totals.totalEurLow.toFixed(2),
        totalEurTrend: totals.totalEurTrend.toFixed(2),
      },
    });

  return { totals, prices };
}

export async function getPortfolioHistory(userId: string, limit = 90) {
  const db = getDb();
  return db
    .select()
    .from(userPortfolioSnapshots)
    .where(eq(userPortfolioSnapshots.userId, userId))
    .orderBy(desc(userPortfolioSnapshots.snapshotDate))
    .limit(limit);
}

export async function refreshAllUserPortfolioSnapshots() {
  const db = getDb();
  const users = await db.select({ id: collectionEntries.userId }).from(collectionEntries);
  const unique = [...new Set(users.map((u) => u.id))];
  for (const userId of unique) {
    await upsertTodayPortfolioSnapshot(userId);
  }
}