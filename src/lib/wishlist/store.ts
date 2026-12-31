import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  collectionEntries,
  friendships,
  printings,
  profiles,
  wishlistItems,
} from "@/db/schema";
import {
  buildDecklistCatalogIndex,
  type DecklistCatalogPrinting,
} from "@/lib/decklist/compare";
import { getLatestPricesForPrintings } from "@/lib/pricing";
import {
  addWishlistQuantity,
  collectWishlistSaveRows,
  printingIdsForWishlistItem,
  type WishlistSaveCard,
  WISHLIST_QUANTITY_MAX,
} from "@/lib/wishlist/match";
import { buildWishlistView, type WishlistView } from "@/lib/wishlist/view";

async function loadRiftboundCatalog(): Promise<DecklistCatalogPrinting[]> {
  const db = getDb();
  return db
    .select({
      id: printings.id,
      oracleId: printings.oracleId,
      name: printings.name,
      cleanName: printings.cleanName,
    })
    .from(printings)
    .where(eq(printings.game, "riftbound"));
}

async function loadHoldings(userId: string) {
  const db = getDb();
  return db
    .select({
      printingId: collectionEntries.printingId,
      quantity: collectionEntries.quantity,
    })
    .from(collectionEntries)
    .where(eq(collectionEntries.userId, userId));
}

async function loadWishlistRows(userId: string) {
  const db = getDb();
  return db
    .select({
      id: wishlistItems.id,
      oracleId: wishlistItems.oracleId,
      name: wishlistItems.name,
      quantity: wishlistItems.quantity,
    })
    .from(wishlistItems)
    .where(eq(wishlistItems.userId, userId));
}

/**
 * Lê a lista, o catálogo, a coleção e os preços em série.
 * Na Vercel há uma ligação Postgres de cada vez.
 */
export async function loadWishlistView(userId: string): Promise<WishlistView> {
  const items = await loadWishlistRows(userId);
  const catalog = await loadRiftboundCatalog();
  const holdings = await loadHoldings(userId);
  const index = buildDecklistCatalogIndex(catalog);
  const printingIds = new Set<string>();
  for (const item of items) {
    for (const id of printingIdsForWishlistItem(index, item)) {
      printingIds.add(id);
    }
  }
  const prices = await getLatestPricesForPrintings([...printingIds]);
  return buildWishlistView({ items, catalog, holdings, prices });
}

export async function saveMissingCardsToWishlist(
  userId: string,
  cards: readonly WishlistSaveCard[],
): Promise<{ saved: number; view: WishlistView }> {
  const catalog = await loadRiftboundCatalog();
  const incoming = collectWishlistSaveRows(catalog, cards);
  if (incoming.length === 0) {
    return { saved: 0, view: await loadWishlistView(userId) };
  }

  const db = getDb();
  const existing = await db
    .select({
      identityKey: wishlistItems.identityKey,
      quantity: wishlistItems.quantity,
    })
    .from(wishlistItems)
    .where(eq(wishlistItems.userId, userId));
  const quantityByKey = new Map(
    existing.map((row) => [row.identityKey, row.quantity]),
  );

  for (const row of incoming) {
    const current = quantityByKey.get(row.identityKey) ?? 0;
    const quantity = addWishlistQuantity(current, row.quantity);
    await db
      .insert(wishlistItems)
      .values({
        userId,
        identityKey: row.identityKey,
        oracleId: row.oracleId,
        nameKey: row.nameKey,
        name: row.name,
        quantity,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [wishlistItems.userId, wishlistItems.identityKey],
        set: {
          oracleId: row.oracleId,
          nameKey: row.nameKey,
          name: row.name,
          quantity: sql`least(${WISHLIST_QUANTITY_MAX}, ${wishlistItems.quantity} + ${row.quantity})`,
          updatedAt: new Date(),
        },
      });
  }

  return { saved: incoming.length, view: await loadWishlistView(userId) };
}

export async function deleteWishlistItem(
  userId: string,
  itemId: string,
): Promise<boolean> {
  const db = getDb();
  const deleted = await db
    .delete(wishlistItems)
    .where(and(eq(wishlistItems.userId, userId), eq(wishlistItems.id, itemId)))
    .returning({ id: wishlistItems.id });
  return deleted.length > 0;
}

export async function clearWishlist(userId: string): Promise<void> {
  const db = getDb();
  await db.delete(wishlistItems).where(eq(wishlistItems.userId, userId));
}

export async function loadFriendWishlistView(
  viewerId: string,
  friendId: string,
): Promise<{ displayName: string | null; nickname: string | null; view: WishlistView } | null> {
  const db = getDb();
  const [link] = await db
    .select({ nickname: friendships.nickname })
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
    .select({ displayName: profiles.displayName })
    .from(profiles)
    .where(eq(profiles.id, friendId))
    .limit(1);

  if (!friendProfile) {
    return null;
  }

  const view = await loadWishlistView(friendId);
  return {
    displayName: friendProfile.displayName,
    nickname: link.nickname,
    view,
  };
}
