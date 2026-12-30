import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { summarizeCollection } from "@/lib/collection-summary";
import type { FriendCollectionEntry } from "@/lib/friend-collection";
import {
  collectionEntries,
  friendships,
  printings,
  profiles,
} from "@/db/schema";
import { getLatestPricesForPrintings, pickPrice } from "@/lib/pricing";
import { getScanFinishesByPrintingId } from "@/lib/printings/available-finishes";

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

  const friend = {
    ...friendProfile,
    nickname: link.nickname,
  };

  const holdings = await db
    .select({
      printingId: collectionEntries.printingId,
      oracleId: printings.oracleId,
      game: printings.game,
      finish: collectionEntries.finish,
      quantity: collectionEntries.quantity,
      name: printings.name,
      setCode: printings.setCode,
      setName: printings.setName,
      imgUrl: printings.imgUrl,
      cardType: printings.cardType,
      collectorNumber: printings.collectorNumber,
      riftboundId: printings.riftboundId,
      rarity: printings.rarity,
    })
    .from(collectionEntries)
    .innerJoin(printings, eq(printings.id, collectionEntries.printingId))
    .where(eq(collectionEntries.userId, friendId));

  const printingIds = holdings.map((h) => h.printingId);
  const prices = await getLatestPricesForPrintings(printingIds);
  const finishes = await getScanFinishesByPrintingId(db, printingIds);

  const entries: FriendCollectionEntry[] = holdings.map((row) => {
    const price = pickPrice(prices, row.printingId, row.finish);
    return {
      ...row,
      eurTrend: price.eurTrend,
      availableFinishes: finishes[row.printingId] ?? [row.finish],
    };
  });

  return {
    friend,
    entries,
    totals: summarizeCollection(entries),
  };
}

export async function setFriendNickname(
  viewerId: string,
  friendId: string,
  nickname: string | null,
) {
  const db = getDb();
  const [updated] = await db
    .update(friendships)
    .set({ nickname })
    .where(
      and(
        eq(friendships.userId, viewerId),
        eq(friendships.friendId, friendId),
        eq(friendships.status, "accepted"),
      ),
    )
    .returning({
      friendId: friendships.friendId,
      nickname: friendships.nickname,
    });
  return updated ?? null;
}
