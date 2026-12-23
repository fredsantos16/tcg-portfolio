import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { collectionEntries, userPortfolioSnapshots } from "@/db/schema";
import { getLatestPricesForPrintings, pickPrice } from "@/lib/pricing";

export async function computePortfolioTotals(userId: string) {
  const db = getDb();
  const holdings = await db
    .select()
    .from(collectionEntries)
    .where(eq(collectionEntries.userId, userId));

  const printingIds = [...new Set(holdings.map((h) => h.printingId))];
  const prices = await getLatestPricesForPrintings(printingIds);

  let totalLow = 0;
  let totalTrend = 0;

  for (const row of holdings) {
    const price = pickPrice(prices, row.printingId, row.finish);
    if (price.eurLow != null) {
      totalLow += price.eurLow * row.quantity;
    }
    if (price.eurTrend != null) {
      totalTrend += price.eurTrend * row.quantity;
    }
  }

  return {
    totalEurLow: Math.round(totalLow * 100) / 100,
    totalEurTrend: Math.round(totalTrend * 100) / 100,
    holdingsCount: holdings.length,
  };
}

export async function upsertTodayPortfolioSnapshot(userId: string) {
  const totals = await computePortfolioTotals(userId);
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

  return totals;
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