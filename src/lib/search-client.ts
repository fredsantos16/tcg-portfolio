import type { GameSlug } from "@/lib/games";
import type { CardFinishOption } from "@/lib/printings/available-finishes";

export type PrintingSearchHit = {
  id: string;
  oracleId: string | null;
  name: string;
  setCode: string;
  setName: string;
  imgUrl: string | null;
  cardType: string | null;
  riftboundId: string | null;
  collectorNumber: number | null;
  rarity: string | null;
  game: GameSlug;
  catalogFinishes: CardFinishOption[] | null;
};

/** Resposta segura de `/api/printings/search` (nunca lança). */
export async function fetchPrintingSearch(
  query: string,
): Promise<PrintingSearchHit[]> {
  const q = query.trim();
  if (q.length < 2) {
    return [];
  }
  try {
    const res = await fetch(
      `/api/printings/search?q=${encodeURIComponent(q)}`,
    );
    if (!res.ok) {
      return [];
    }
    const data = (await res.json()) as { results?: PrintingSearchHit[] };
    if (!Array.isArray(data.results)) {
      return [];
    }
    return data.results.map((hit) => ({
      ...hit,
      cardType: hit.cardType ?? null,
      riftboundId: hit.riftboundId ?? null,
      collectorNumber:
        typeof hit.collectorNumber === "number" ? hit.collectorNumber : null,
      rarity: hit.rarity ?? null,
    }));
  } catch {
    return [];
  }
}

/** Versões do Scan: mesmo set e promos da carta. Nunca lança. */
export async function fetchPrintingVersions(
  printingId: string,
): Promise<PrintingSearchHit[]> {
  const id = printingId.trim();
  if (!id) {
    return [];
  }
  try {
    const res = await fetch(
      `/api/printings/versions?id=${encodeURIComponent(id)}`,
    );
    if (!res.ok) {
      return [];
    }
    const data = (await res.json()) as { results?: PrintingSearchHit[] };
    if (!Array.isArray(data.results)) {
      return [];
    }
    return data.results.map((hit) => ({
      ...hit,
      cardType: hit.cardType ?? null,
      riftboundId: hit.riftboundId ?? null,
      collectorNumber:
        typeof hit.collectorNumber === "number" ? hit.collectorNumber : null,
      rarity: hit.rarity ?? null,
    }));
  } catch {
    return [];
  }
}

export async function fetchPrintingFinishes(
  printingIds: string[],
): Promise<Record<string, CardFinishOption[]>> {
  const ids = [...new Set(printingIds.filter(Boolean))];
  if (ids.length === 0) {
    return {};
  }
  try {
    const res = await fetch(
      `/api/printings/finishes?ids=${encodeURIComponent(ids.join(","))}`,
    );
    if (!res.ok) {
      return {};
    }
    const data = (await res.json()) as {
      finishesByPrintingId?: Record<string, CardFinishOption[]>;
    };
    return data.finishesByPrintingId ?? {};
  } catch {
    return {};
  }
}
