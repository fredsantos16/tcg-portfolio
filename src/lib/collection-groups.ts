import type { CardFinishOption } from "@/lib/printings/available-finishes";
import type { GameSlug } from "@/lib/games";

export type CollectionFinishCopy = {
  finish: CardFinishOption;
  quantity: number;
  eurTrend: number | null;
};

export type CollectionHolding = {
  printingId: string;
  oracleId: string | null;
  game: GameSlug;
  name: string;
  setCode: string;
  setName: string;
  imgUrl: string | null;
  cardType: string | null;
  collectorNumber: number | null;
  riftboundId: string | null;
  rarity: string | null;
  finish: CardFinishOption;
  quantity: number;
  eurTrend: number | null;
  availableFinishes: CardFinishOption[];
};

export type CollectionGroup = {
  printingId: string;
  oracleId: string | null;
  game: GameSlug;
  name: string;
  setCode: string;
  setName: string;
  imgUrl: string | null;
  cardType: string | null;
  collectorNumber: number | null;
  riftboundId: string | null;
  rarity: string | null;
  availableFinishes: CardFinishOption[];
  copies: CollectionFinishCopy[];
  totalQuantity: number;
  pricedQuantity: number;
  totalEurTrend: number;
};

const FINISH_ORDER: CardFinishOption[] = ["normal", "foil"];

export function sortFinishes(finishes: Iterable<CardFinishOption>): CardFinishOption[] {
  const set = new Set(finishes);
  return FINISH_ORDER.filter((finish) => set.has(finish));
}

export function groupCollectionRows(rows: readonly CollectionHolding[]): CollectionGroup[] {
  const groups = new Map<string, CollectionGroup>();

  for (const row of rows) {
    const existing = groups.get(row.printingId);
    const copy: CollectionFinishCopy = {
      finish: row.finish,
      quantity: row.quantity,
      eurTrend: row.eurTrend,
    };

    if (!existing) {
      groups.set(row.printingId, {
        printingId: row.printingId,
        oracleId: row.oracleId,
        game: row.game,
        name: row.name,
        setCode: row.setCode,
        setName: row.setName,
        imgUrl: row.imgUrl,
        cardType: row.cardType,
        collectorNumber: row.collectorNumber,
        riftboundId: row.riftboundId,
        rarity: row.rarity,
        availableFinishes: sortFinishes(
          row.availableFinishes.length > 0 ? row.availableFinishes : [row.finish],
        ),
        copies: [copy],
        totalQuantity: row.quantity,
        pricedQuantity: row.eurTrend != null ? row.quantity : 0,
        totalEurTrend: row.eurTrend != null ? row.eurTrend * row.quantity : 0,
      });
      continue;
    }

    existing.copies.push(copy);
    existing.totalQuantity += row.quantity;
    if (row.eurTrend != null) {
      existing.pricedQuantity += row.quantity;
      existing.totalEurTrend += row.eurTrend * row.quantity;
    }
    existing.availableFinishes = sortFinishes([
      ...existing.availableFinishes,
      ...row.availableFinishes,
      row.finish,
    ]);
  }

  for (const group of groups.values()) {
    group.copies.sort(
      (a, b) => FINISH_ORDER.indexOf(a.finish) - FINISH_ORDER.indexOf(b.finish),
    );
    group.totalEurTrend = Math.round(group.totalEurTrend * 100) / 100;
  }

  return [...groups.values()];
}

/** Preço unitário da versão mais cara que o utilizador tem. */
export function displayUnitEurTrend(group: CollectionGroup): number | null {
  let max: number | null = null;
  for (const copy of group.copies) {
    if (copy.quantity <= 0 || copy.eurTrend == null) {
      continue;
    }
    if (max == null || copy.eurTrend > max) {
      max = copy.eurTrend;
    }
  }
  return max;
}

/** Maior preço unitário primeiro; cartas sem preço ficam no fim, depois por nome. */
export function sortGroupsByValueDesc(groups: readonly CollectionGroup[]): CollectionGroup[] {
  return [...groups].sort((a, b) => {
    const aPrice = displayUnitEurTrend(a);
    const bPrice = displayUnitEurTrend(b);
    const aPriced = aPrice != null;
    const bPriced = bPrice != null;
    if (aPriced !== bPriced) {
      return aPriced ? -1 : 1;
    }
    if (aPrice != null && bPrice != null && aPrice !== bPrice) {
      return bPrice - aPrice;
    }
    return a.name.localeCompare(b.name, "pt");
  });
}

export function filterHoldingsByGame<T extends { game: GameSlug }>(
  rows: readonly T[],
  game: GameSlug | "all",
): T[] {
  if (game === "all") {
    return [...rows];
  }
  return rows.filter((row) => row.game === game);
}

export function finishesForCard(group: CollectionGroup): CardFinishOption[] {
  return sortFinishes([
    ...group.availableFinishes,
    ...group.copies.map((copy) => copy.finish),
  ]);
}

export function ownedFinishes(group: CollectionGroup): CardFinishOption[] {
  return sortFinishes(
    group.copies.filter((copy) => copy.quantity > 0).map((copy) => copy.finish),
  );
}

export function quantityForFinish(group: CollectionGroup, finish: CardFinishOption): number {
  return group.copies.find((copy) => copy.finish === finish)?.quantity ?? 0;
}

/**
 * «Mais» pergunta o acabamento quando a carta existe em mais do que uma versão.
 * «Menos» só pergunta quando há exemplares de mais do que um acabamento.
 */
export function stepperNeedsFinishChoice(
  group: CollectionGroup,
  direction: "increment" | "decrement",
): boolean {
  if (direction === "increment") {
    return finishesForCard(group).length > 1;
  }
  return ownedFinishes(group).length > 1;
}

export function finishesForStepper(
  group: CollectionGroup,
  direction: "increment" | "decrement",
): CardFinishOption[] {
  return direction === "increment" ? finishesForCard(group) : ownedFinishes(group);
}

export function defaultFinishForGroup(group: CollectionGroup): CardFinishOption {
  const owned = ownedFinishes(group);
  if (owned.length === 1) {
    return owned[0]!;
  }
  const available = finishesForCard(group);
  if (available.includes("normal")) {
    return "normal";
  }
  return available[0] ?? "normal";
}
