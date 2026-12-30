import {
  collectionSetOptions,
  filterCollectionHoldings,
  sortCollectionGroups,
  type CollectionSetFilterValue,
  type CollectionSetOption,
  type CollectionTypeFilterValue,
} from "@/lib/collection-filters";
import {
  filterHoldingsByGame,
  groupCollectionRows,
  type CollectionGroup,
  type CollectionHolding,
} from "@/lib/collection-groups";
import { summarizeCollection } from "@/lib/collection-summary";
import type { GameFilter } from "@/lib/games";
import type { CardFinishOption } from "@/lib/printings/available-finishes";

/** Linha da coleção partilhada, já com preço e acabamentos do catálogo. */
export type FriendCollectionEntry = {
  printingId: string;
  oracleId: string | null;
  game: CollectionHolding["game"];
  finish: CardFinishOption;
  quantity: number;
  name: string;
  setCode: string;
  setName: string;
  imgUrl: string | null;
  cardType: string | null;
  collectorNumber: number | null;
  riftboundId: string | null;
  rarity: string | null;
  eurTrend: number | null;
  availableFinishes: CardFinishOption[];
};

export type FriendCollectionBrowseFilters = {
  gameFilter: GameFilter;
  query: string;
  setFilter: CollectionSetFilterValue;
  typeFilter: CollectionTypeFilterValue;
};

export type FriendCollectionBrowseResult = {
  gameRows: CollectionHolding[];
  setOptions: CollectionSetOption[];
  groups: CollectionGroup[];
  totals: ReturnType<typeof summarizeCollection>;
};

/** Converte as linhas partilhadas no mesmo formato da Coleção do dono. */
export function friendEntriesToHoldings(
  entries: readonly FriendCollectionEntry[],
): CollectionHolding[] {
  return entries.map((entry) => ({
    printingId: entry.printingId,
    oracleId: entry.oracleId,
    game: entry.game,
    finish: entry.finish,
    quantity: entry.quantity,
    name: entry.name,
    setCode: entry.setCode,
    setName: entry.setName,
    imgUrl: entry.imgUrl,
    cardType: entry.cardType,
    collectorNumber: entry.collectorNumber,
    riftboundId: entry.riftboundId,
    rarity: entry.rarity,
    eurTrend: entry.eurTrend,
    availableFinishes:
      entry.availableFinishes.length > 0 ? entry.availableFinishes : [entry.finish],
  }));
}

/**
 * Pesquisa, filtros, agrupamento e ordem iguais aos da Coleção:
 * sem edição, preço unitário alto → baixo; com edição, número de coleção.
 */
export function browseFriendCollection(
  rows: readonly CollectionHolding[],
  filters: FriendCollectionBrowseFilters,
): FriendCollectionBrowseResult {
  const gameRows = filterHoldingsByGame(rows, filters.gameFilter);
  const setOptions = collectionSetOptions(gameRows);
  const filteredRows = filterCollectionHoldings(gameRows, {
    query: filters.query,
    setCode: filters.setFilter,
    type: filters.typeFilter,
  });
  const groups = sortCollectionGroups(
    groupCollectionRows(filteredRows),
    filters.setFilter,
  );

  return {
    gameRows,
    setOptions,
    groups,
    totals: summarizeCollection(gameRows),
  };
}
