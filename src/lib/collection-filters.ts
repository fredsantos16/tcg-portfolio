import {
  sortGroupsByValueDesc,
  type CollectionGroup,
  type CollectionHolding,
} from "@/lib/collection-groups";

export const COLLECTION_TYPE_FILTERS = [
  "Legend",
  "Unit",
  "Spell",
  "Gear",
  "Rune",
  "Battlefield",
  "Alternate Art",
  "Overnumbered",
  "Signature",
  "Metal",
  "Promo",
] as const;

export type CollectionTypeFilter = (typeof COLLECTION_TYPE_FILTERS)[number];
export type CollectionTypeFilterValue = CollectionTypeFilter | "all";
export type CollectionSetFilterValue = string | "all";

export const COLLECTION_TYPE_FILTER_LABELS: Record<CollectionTypeFilter, string> = {
  Legend: "Legend",
  Unit: "Unit",
  Spell: "Spell",
  Gear: "Gear",
  Rune: "Rune",
  Battlefield: "Battlefield",
  "Alternate Art": "Alternate Art",
  Overnumbered: "Overnumbered",
  Signature: "Signature",
  Metal: "Metal",
  Promo: "Promo",
};

const CARD_TYPE_FILTERS = new Set<CollectionTypeFilter>([
  "Legend",
  "Unit",
  "Spell",
  "Gear",
  "Rune",
  "Battlefield",
]);

const NAME_SUFFIX_FILTERS: Record<
  Exclude<CollectionTypeFilter, "Legend" | "Unit" | "Spell" | "Gear" | "Rune" | "Battlefield" | "Promo">,
  readonly string[]
> = {
  "Alternate Art": ["alternate art"],
  Overnumbered: ["overnumbered", "heartsteel overnumbered"],
  Signature: ["signature", "heartsteel signature"],
  Metal: ["metal"],
};

export const COLLECTION_ADD_QUANTITY_MIN = 1;
export const COLLECTION_ADD_QUANTITY_MAX = 99;
export const COLLECTION_QUANTITY_MAX = 9999;

export type CollectionSetOption = {
  setCode: string;
  setName: string;
};

type CollectionSearchFields = {
  name: string;
  setCode: string;
  setName?: string | null;
  collectorNumber?: number | null;
  riftboundId?: string | null;
};

type CollectionTypeFields = {
  name: string;
  cardType: string | null;
  rarity?: string | null;
};

/** Normaliza texto para pesquisa: minúsculas, sem acentos, espaços colapsados. */
export function normalizeCollectionSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function trailingNameSuffix(name: string): string | null {
  const match = /\(([^)]+)\)\s*$/.exec(name.trim());
  if (!match?.[1]) {
    return null;
  }
  return normalizeCollectionSearchText(match[1]);
}

function matchesNameSuffix(
  name: string,
  suffixes: readonly string[],
): boolean {
  const suffix = trailingNameSuffix(name);
  return suffix != null && suffixes.includes(suffix);
}

export function matchesCollectionTypeFilter(
  card: CollectionTypeFields,
  filter: CollectionTypeFilterValue,
): boolean {
  if (filter === "all") {
    return true;
  }
  if (CARD_TYPE_FILTERS.has(filter)) {
    return card.cardType === filter;
  }
  if (filter === "Promo") {
    return (card.rarity ?? "").trim().toLowerCase() === "promo";
  }
  if (filter in NAME_SUFFIX_FILTERS) {
    return matchesNameSuffix(
      card.name,
      NAME_SUFFIX_FILTERS[filter as keyof typeof NAME_SUFFIX_FILTERS],
    );
  }
  return false;
}

function collectionSearchHaystack(card: CollectionSearchFields): string {
  const parts = [card.name, card.setCode, card.setName ?? "", card.riftboundId ?? ""];
  if (typeof card.collectorNumber === "number" && Number.isFinite(card.collectorNumber)) {
    parts.push(String(card.collectorNumber));
    parts.push(String(card.collectorNumber).padStart(3, "0"));
  }
  return normalizeCollectionSearchText(parts.filter(Boolean).join(" "));
}

export function matchesCollectionSearch(
  card: CollectionSearchFields,
  query: string,
): boolean {
  const needle = normalizeCollectionSearchText(query);
  if (!needle) {
    return true;
  }
  return collectionSearchHaystack(card).includes(needle);
}

export function filterCollectionHoldings(
  rows: readonly CollectionHolding[],
  filters: {
    query: string;
    setCode: CollectionSetFilterValue;
    type: CollectionTypeFilterValue;
  },
): CollectionHolding[] {
  return rows.filter((row) => {
    if (filters.setCode !== "all" && row.setCode !== filters.setCode) {
      return false;
    }
    if (!matchesCollectionTypeFilter(row, filters.type)) {
      return false;
    }
    return matchesCollectionSearch(row, filters.query);
  });
}

export function collectionSetOptions(
  rows: readonly Pick<CollectionHolding, "setCode" | "setName">[],
): CollectionSetOption[] {
  const byCode = new Map<string, string>();
  for (const row of rows) {
    const code = row.setCode.trim();
    if (!code || byCode.has(code)) {
      continue;
    }
    byCode.set(code, row.setName.trim() || code);
  }
  return [...byCode.entries()]
    .map(([setCode, setName]) => ({ setCode, setName }))
    .sort((a, b) => {
      const byName = a.setName.localeCompare(b.setName, "pt");
      if (byName !== 0) {
        return byName;
      }
      return a.setCode.localeCompare(b.setCode, "pt");
    });
}

/** O X da pesquisa da Coleção aparece com qualquer texto, como no Scan. */
export function collectionSearchClearVisible(query: string): boolean {
  return query.length > 0;
}

export type CollectionFilterChipKind = "set" | "type";

export type CollectionFilterChip = {
  kind: CollectionFilterChipKind;
  label: string;
};

export function collectionSetFilterLabel(
  setCode: string,
  setOptions: readonly CollectionSetOption[],
): string {
  const option = setOptions.find((entry) => entry.setCode === setCode);
  if (!option) {
    return setCode;
  }
  return `${option.setCode} · ${option.setName}`;
}

/** Chips só para edição e tipo activos. A pesquisa e o TCG ficam de fora. */
export function collectionActiveFilterChips(input: {
  setFilter: CollectionSetFilterValue;
  typeFilter: CollectionTypeFilterValue;
  setOptions: readonly CollectionSetOption[];
}): CollectionFilterChip[] {
  const chips: CollectionFilterChip[] = [];
  if (input.setFilter !== "all") {
    chips.push({
      kind: "set",
      label: collectionSetFilterLabel(input.setFilter, input.setOptions),
    });
  }
  if (input.typeFilter !== "all") {
    chips.push({
      kind: "type",
      label: COLLECTION_TYPE_FILTER_LABELS[input.typeFilter],
    });
  }
  return chips;
}

/**
 * Compara `riftboundId` na ordem impressa: `007` antes de `007a`,
 * `299` antes de `299*`. Números no id comparam-se pelo valor.
 */
export function compareRiftboundIds(
  left: string | null | undefined,
  right: string | null | undefined,
): number {
  const a = (left ?? "").trim().toLowerCase();
  const b = (right ?? "").trim().toLowerCase();
  if (!a && !b) {
    return 0;
  }
  if (!a) {
    return 1;
  }
  if (!b) {
    return -1;
  }

  const tokensA = a.split(/[^a-z0-9*]+/).filter(Boolean);
  const tokensB = b.split(/[^a-z0-9*]+/).filter(Boolean);
  const length = Math.max(tokensA.length, tokensB.length);

  for (let index = 0; index < length; index += 1) {
    const tokenA = tokensA[index];
    const tokenB = tokensB[index];
    if (tokenA == null) {
      return -1;
    }
    if (tokenB == null) {
      return 1;
    }
    const compared = compareRiftboundIdToken(tokenA, tokenB);
    if (compared !== 0) {
      return compared;
    }
  }
  return 0;
}

function compareRiftboundIdToken(left: string, right: string): number {
  const parsedA = parseRiftboundIdToken(left);
  const parsedB = parseRiftboundIdToken(right);

  if (parsedA.number != null && parsedB.number != null && parsedA.number !== parsedB.number) {
    return parsedA.number - parsedB.number;
  }
  if (parsedA.prefix !== parsedB.prefix) {
    return parsedA.prefix.localeCompare(parsedB.prefix, "en");
  }
  if (parsedA.letter !== parsedB.letter) {
    if (!parsedA.letter) {
      return -1;
    }
    if (!parsedB.letter) {
      return 1;
    }
    return parsedA.letter.localeCompare(parsedB.letter, "en");
  }
  if (parsedA.star !== parsedB.star) {
    return parsedA.star ? 1 : -1;
  }
  return left.localeCompare(right, "en");
}

function parseRiftboundIdToken(token: string): {
  prefix: string;
  number: number | null;
  letter: string;
  star: boolean;
} {
  const match = /^([a-z]*)(\d+)([a-z]*)(\*?)$/.exec(token);
  if (!match) {
    return {
      prefix: token.replace(/\*$/, ""),
      number: null,
      letter: "",
      star: token.endsWith("*"),
    };
  }
  return {
    prefix: match[1] ?? "",
    number: Number(match[2]),
    letter: match[3] ?? "",
    star: match[4] === "*",
  };
}

function compareNullableCollectorNumbers(
  left: number | null,
  right: number | null,
): number {
  const leftMissing = left == null || !Number.isFinite(left);
  const rightMissing = right == null || !Number.isFinite(right);
  if (leftMissing !== rightMissing) {
    return leftMissing ? 1 : -1;
  }
  if (leftMissing || rightMissing) {
    return 0;
  }
  return left - right;
}

/** Dentro de um set: número de coleção, depois `riftboundId`, depois nome. */
export function sortGroupsByCollectorNumber(
  groups: readonly CollectionGroup[],
): CollectionGroup[] {
  return [...groups].sort((a, b) => {
    const byNumber = compareNullableCollectorNumbers(
      a.collectorNumber,
      b.collectorNumber,
    );
    if (byNumber !== 0) {
      return byNumber;
    }
    const byId = compareRiftboundIds(a.riftboundId, b.riftboundId);
    if (byId !== 0) {
      return byId;
    }
    return a.name.localeCompare(b.name, "pt");
  });
}

export function sortCollectionGroups(
  groups: readonly CollectionGroup[],
  setFilter: CollectionSetFilterValue,
): CollectionGroup[] {
  if (setFilter === "all") {
    return sortGroupsByValueDesc(groups);
  }
  return sortGroupsByCollectorNumber(groups);
}

export function clampCollectionAddQuantity(value: number): number {
  if (!Number.isFinite(value)) {
    return COLLECTION_ADD_QUANTITY_MIN;
  }
  return Math.min(
    COLLECTION_ADD_QUANTITY_MAX,
    Math.max(COLLECTION_ADD_QUANTITY_MIN, Math.trunc(value)),
  );
}

export function nextQuantityAfterCollectionAdd(
  existingQuantity: number,
  addQuantity: number,
): number {
  const current = Number.isFinite(existingQuantity)
    ? Math.max(0, Math.trunc(existingQuantity))
    : 0;
  return Math.min(
    COLLECTION_QUANTITY_MAX,
    current + clampCollectionAddQuantity(addQuantity),
  );
}
