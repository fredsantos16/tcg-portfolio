import { canonicalPlayCardName } from "@/lib/play/canonical-name";
import { pickPrice, type LatestPriceMap } from "@/lib/pricing";
import { decklistNameKey } from "@/lib/decklist/names";
import type { ParsedDecklist } from "@/lib/decklist/parse";

export type DecklistCatalogPrinting = {
  id: string;
  oracleId: string | null;
  name: string;
  cleanName: string;
};

export type DecklistHolding = {
  printingId: string;
  quantity: number;
};

export type MissingDecklistCard = {
  name: string;
  owned: number;
  missing: number;
  unitTrend: number | null;
  lineTotal: number | null;
};

export type UnrecognizedDecklistName = {
  name: string;
};

export type DecklistCompareResult = {
  complete: boolean;
  missing: MissingDecklistCard[];
  unrecognized: UnrecognizedDecklistName[];
  totalEur: number;
  partial: boolean;
  missingCopies: number;
  pricedMissingCopies: number;
};

type CatalogIndex = {
  printingsById: Map<string, DecklistCatalogPrinting>;
  idsByNameKey: Map<string, string[]>;
  idsByOracleId: Map<string, string[]>;
  idsByCanonicalName: Map<string, string[]>;
};

function pushId(map: Map<string, string[]>, key: string, id: string) {
  const list = map.get(key);
  if (list) {
    if (!list.includes(id)) {
      list.push(id);
    }
    return;
  }
  map.set(key, [id]);
}

export function buildDecklistCatalogIndex(
  printings: readonly DecklistCatalogPrinting[],
): CatalogIndex {
  const printingsById = new Map<string, DecklistCatalogPrinting>();
  const idsByNameKey = new Map<string, string[]>();
  const idsByOracleId = new Map<string, string[]>();
  const idsByCanonicalName = new Map<string, string[]>();

  for (const printing of printings) {
    printingsById.set(printing.id, printing);
    const nameKey = decklistNameKey(printing.name);
    const cleanKey = decklistNameKey(printing.cleanName);
    if (nameKey) {
      pushId(idsByNameKey, nameKey, printing.id);
      pushId(idsByCanonicalName, nameKey, printing.id);
    }
    if (cleanKey && cleanKey !== nameKey) {
      pushId(idsByNameKey, cleanKey, printing.id);
    }
    if (printing.oracleId) {
      pushId(idsByOracleId, printing.oracleId, printing.id);
    }
  }

  return { printingsById, idsByNameKey, idsByOracleId, idsByCanonicalName };
}

/**
 * Identidade da carta: `oracleId` quando existe; senão o nome canónico.
 * Qualquer impressão com o mesmo oracleId, ou o mesmo nome canónico, entra
 * no grupo — base, arte alternativa, metal, foil e normal.
 */
export function printingIdsForDecklistName(
  index: CatalogIndex,
  name: string,
): string[] {
  const key = decklistNameKey(name);
  if (!key) {
    return [];
  }
  const matched = index.idsByNameKey.get(key) ?? [];
  if (matched.length === 0) {
    return [];
  }

  const ids = new Set<string>();
  const oracleIds = new Set<string>();
  for (const id of matched) {
    ids.add(id);
    const printing = index.printingsById.get(id);
    if (printing?.oracleId) {
      oracleIds.add(printing.oracleId);
    }
    for (const sibling of index.idsByCanonicalName.get(key) ?? []) {
      ids.add(sibling);
    }
  }
  for (const oracleId of oracleIds) {
    for (const sibling of index.idsByOracleId.get(oracleId) ?? []) {
      ids.add(sibling);
    }
  }
  return [...ids];
}

const FINISHES = ["normal", "foil"] as const;

/** Trend mais baixo entre todas as impressões e acabamentos da carta. */
export function cheapestTrendForPrintings(
  prices: LatestPriceMap,
  printingIds: readonly string[],
): number | null {
  let cheapest: number | null = null;
  for (const printingId of printingIds) {
    for (const finish of FINISHES) {
      const trend = pickPrice(prices, printingId, finish).eurTrend;
      if (trend == null) {
        continue;
      }
      if (cheapest == null || trend < cheapest) {
        cheapest = trend;
      }
    }
  }
  return cheapest;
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

function displayNameForMatch(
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

function roundEur(value: number): number {
  return Math.round(value * 100) / 100;
}

export function compareDecklist(input: {
  parsed: ParsedDecklist;
  catalog: readonly DecklistCatalogPrinting[];
  holdings: readonly DecklistHolding[];
  prices: LatestPriceMap;
}): DecklistCompareResult {
  const index = buildDecklistCatalogIndex(input.catalog);
  const missing: MissingDecklistCard[] = [];
  const unrecognized: UnrecognizedDecklistName[] = input.parsed.unrecognizedLines.map(
    (name) => ({ name }),
  );

  for (const card of input.parsed.cards) {
    const printingIds = printingIdsForDecklistName(index, card.name);
    if (printingIds.length === 0) {
      unrecognized.push({ name: card.name });
      continue;
    }

    const owned = ownedCopies(input.holdings, new Set(printingIds));
    const stillMissing = card.quantity - owned;
    if (stillMissing <= 0) {
      continue;
    }

    const unitTrend = cheapestTrendForPrintings(input.prices, printingIds);
    missing.push({
      name: displayNameForMatch(index, printingIds, card.name),
      owned,
      missing: stillMissing,
      unitTrend,
      lineTotal: unitTrend == null ? null : roundEur(unitTrend * stillMissing),
    });
  }

  missing.sort((a, b) => a.name.localeCompare(b.name, "en"));
  unrecognized.sort((a, b) => a.name.localeCompare(b.name, "en"));

  let totalEur = 0;
  let missingCopies = 0;
  let pricedMissingCopies = 0;
  for (const card of missing) {
    missingCopies += card.missing;
    if (card.lineTotal != null) {
      totalEur += card.lineTotal;
      pricedMissingCopies += card.missing;
    }
  }

  const partial = missing.some((card) => card.unitTrend == null);
  const complete = missing.length === 0 && unrecognized.length === 0;

  return {
    complete,
    missing,
    unrecognized,
    totalEur: roundEur(totalEur),
    partial,
    missingCopies,
    pricedMissingCopies,
  };
}

export function matchedPrintingIds(
  parsed: ParsedDecklist,
  catalog: readonly DecklistCatalogPrinting[],
): string[] {
  const index = buildDecklistCatalogIndex(catalog);
  const ids = new Set<string>();
  for (const card of parsed.cards) {
    for (const id of printingIdsForDecklistName(index, card.name)) {
      ids.add(id);
    }
  }
  return [...ids];
}
