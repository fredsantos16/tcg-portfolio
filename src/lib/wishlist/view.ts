import {
  buildDecklistCatalogIndex,
  cheapestTrendForPrintings,
  type DecklistCatalogPrinting,
  type DecklistHolding,
} from "@/lib/decklist/compare";
import type { LatestPriceMap } from "@/lib/pricing";
import { printingIdsForWishlistItem } from "@/lib/wishlist/match";

export type WishlistStoredItem = {
  id: string;
  oracleId: string | null;
  name: string;
  quantity: number;
};

export type WishlistViewCard = {
  id: string;
  name: string;
  quantity: number;
  owned: number;
  unitTrend: number | null;
  lineTotal: number | null;
};

export type WishlistView = {
  cards: WishlistViewCard[];
  copies: number;
  pricedCopies: number;
  totalEur: number;
  partial: boolean;
};

function roundEur(value: number): number {
  return Math.round(value * 100) / 100;
}

function ownedCopies(
  holdings: readonly DecklistHolding[],
  printingIds: ReadonlySet<string>,
): number {
  let owned = 0;
  for (const holding of holdings) {
    if (printingIds.has(holding.printingId)) {
      owned += holding.quantity;
    }
  }
  return owned;
}

/**
 * A quantidade guardada é o que se pediu para comprar.
 * O preço usa o trend mais baixo actual; cartas sem trend ficam na lista
 * e o total fica parcial. As cópias que já tens aparecem, mas não baixam
 * sozinhas a quantidade guardada.
 */
export function buildWishlistView(input: {
  items: readonly WishlistStoredItem[];
  catalog: readonly DecklistCatalogPrinting[];
  holdings: readonly DecklistHolding[];
  prices: LatestPriceMap;
}): WishlistView {
  const index = buildDecklistCatalogIndex(input.catalog);
  const cards: WishlistViewCard[] = [];

  for (const item of input.items) {
    const printingIds = printingIdsForWishlistItem(index, item);
    const owned = ownedCopies(input.holdings, new Set(printingIds));
    const unitTrend =
      printingIds.length > 0
        ? cheapestTrendForPrintings(input.prices, printingIds)
        : null;
    cards.push({
      id: item.id,
      name: item.name,
      quantity: item.quantity,
      owned,
      unitTrend,
      lineTotal: unitTrend == null ? null : roundEur(unitTrend * item.quantity),
    });
  }

  cards.sort((a, b) => a.name.localeCompare(b.name, "en"));

  let copies = 0;
  let pricedCopies = 0;
  let totalEur = 0;
  for (const card of cards) {
    copies += card.quantity;
    if (card.lineTotal != null) {
      totalEur += card.lineTotal;
      pricedCopies += card.quantity;
    }
  }

  return {
    cards,
    copies,
    pricedCopies,
    totalEur: roundEur(totalEur),
    partial: cards.some((card) => card.unitTrend == null),
  };
}
