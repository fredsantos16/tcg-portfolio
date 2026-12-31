import { canonicalPlayCardName } from "@/lib/play/canonical-name";
import {
  buildDecklistCatalogIndex,
  printingIdsForDecklistName,
  type DecklistCatalogPrinting,
} from "@/lib/decklist/compare";
import { decklistNameKey } from "@/lib/decklist/names";

export const WISHLIST_QUANTITY_MAX = 999;
export const WISHLIST_SAVE_MAX_CARDS = 80;
export const WISHLIST_NAME_MAX_CHARS = 120;

export type WishlistMatch = {
  identityKey: string;
  oracleId: string | null;
  nameKey: string;
  name: string;
  printingIds: string[];
};

type CatalogIndex = ReturnType<typeof buildDecklistCatalogIndex>;

function oracleIdForPrintings(
  index: CatalogIndex,
  printingIds: readonly string[],
): string | null {
  const oracleIds = new Set<string>();
  for (const id of printingIds) {
    const oracleId = index.printingsById.get(id)?.oracleId;
    if (oracleId) {
      oracleIds.add(oracleId);
    }
  }
  if (oracleIds.size === 1) {
    return [...oracleIds][0] ?? null;
  }
  return null;
}

function displayName(
  index: CatalogIndex,
  printingIds: readonly string[],
  fallback: string,
): string {
  const fallbackKey = decklistNameKey(fallback);
  for (const id of printingIds) {
    const printing = index.printingsById.get(id);
    if (!printing) {
      continue;
    }
    const playable = canonicalPlayCardName(printing.cleanName.trim() || printing.name);
    if (playable && decklistNameKey(playable) === fallbackKey) {
      return playable;
    }
  }
  const first = printingIds[0] ? index.printingsById.get(printingIds[0]) : undefined;
  if (first) {
    return canonicalPlayCardName(first.cleanName.trim() || first.name);
  }
  return fallback;
}

/** Cruza um nome com o catálogo pela mesma regra da decklist. */
export function matchWishlistName(
  catalog: readonly DecklistCatalogPrinting[],
  name: string,
): WishlistMatch | null {
  const index = buildDecklistCatalogIndex(catalog);
  return matchWishlistNameInIndex(index, name);
}

export function matchWishlistNameInIndex(
  index: CatalogIndex,
  name: string,
): WishlistMatch | null {
  const printingIds = printingIdsForDecklistName(index, name);
  if (printingIds.length === 0) {
    return null;
  }
  const nameKey = decklistNameKey(name);
  if (!nameKey) {
    return null;
  }
  const oracleId = oracleIdForPrintings(index, printingIds);
  return {
    identityKey: oracleId ? `oracle:${oracleId}` : `name:${nameKey}`,
    oracleId,
    nameKey,
    name: displayName(index, printingIds, name),
    printingIds,
  };
}

export function printingIdsForWishlistItem(
  index: CatalogIndex,
  item: { oracleId: string | null; name: string },
): string[] {
  if (item.oracleId) {
    const ids = index.idsByOracleId.get(item.oracleId);
    if (ids && ids.length > 0) {
      return ids;
    }
  }
  return printingIdsForDecklistName(index, item.name);
}

export function addWishlistQuantity(current: number, added: number): number {
  const next = current + added;
  if (next > WISHLIST_QUANTITY_MAX) {
    return WISHLIST_QUANTITY_MAX;
  }
  return next;
}

export type WishlistSaveCard = {
  name: string;
  quantity: number;
};

export type WishlistSaveRow = {
  identityKey: string;
  oracleId: string | null;
  nameKey: string;
  name: string;
  quantity: number;
};

/**
 * Junta cartas do mesmo pedido. Nomes fora do catálogo ficam de fora.
 * A quantidade de cada identidade soma-se.
 */
export function collectWishlistSaveRows(
  catalog: readonly DecklistCatalogPrinting[],
  cards: readonly WishlistSaveCard[],
): WishlistSaveRow[] {
  const index = buildDecklistCatalogIndex(catalog);
  const rows = new Map<string, WishlistSaveRow>();

  for (const card of cards) {
    const match = matchWishlistNameInIndex(index, card.name);
    if (!match || card.quantity < 1) {
      continue;
    }
    const existing = rows.get(match.identityKey);
    if (existing) {
      existing.quantity = addWishlistQuantity(existing.quantity, card.quantity);
      continue;
    }
    rows.set(match.identityKey, {
      identityKey: match.identityKey,
      oracleId: match.oracleId,
      nameKey: match.nameKey,
      name: match.name,
      quantity: Math.min(card.quantity, WISHLIST_QUANTITY_MAX),
    });
  }

  return [...rows.values()];
}
