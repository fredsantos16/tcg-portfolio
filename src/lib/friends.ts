import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import {
  collectionEntries,
  friendships,
  printings,
  profiles,
} from "@/db/schema";
import { getLatestPricesForPrintings, pickPrice } from "@/lib/pricing";

export async function getFriendCollection(viewerId: string, friendId: string) {
  const db = getDb();
  const [link] = await db
    .select()
    .from(friendships)
    .where(
      and(
        eq(friendships.userId, viewerId),
        eq(friendships.friendId, friendId),
        eq(friendships.status, "accepted"),
      ),
    )
    .limit(1);

  if (!link) {
    return null;
  }

  const [friendProfile] = await db
    .select({
      id: profiles.id,
      displayName: profiles.displayName,
    })
    .from(profiles)
    .where(eq(profiles.id, friendId))
    .limit(1);

  if (!friendProfile) {
    return null;
  }

  const holdings = await db
    .select({
      printingId: collectionEntries.printingId,
      finish: collectionEntries.finish,
      quantity: collectionEntries.quantity,
      name: printings.name,
      setCode: printings.setCode,
      imgUrl: printings.imgUrl,
    })
    .from(collectionEntries)
    .innerJoin(printings, eq(printings.id, collectionEntries.printingId))
    .where(eq(collectionEntries.userId, friendId));

  const printingIds = holdings.map((h) => h.printingId);
  const prices = await getLatestPricesForPrintings(printingIds);

  let totalTrend = 0;
  const entries = holdings.map((row) => {
    const price = pickPrice(prices, row.printingId, row.finish);
    if (price.eurTrend != null) {
      totalTrend += price.eurTrend * row.quantity;
    }
    return { ...row, eurTrend: price.eurTrend };
  });

  return {
    friend: friendProfile,
    entries,
    totalEurTrend: Math.round(totalTrend * 100) / 100,
  };
}