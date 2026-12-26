import { type ArtFingerprint, bestArtDistance } from "@/lib/scan/art-fingerprint";
import type { CatalogCard, CatalogIndex } from "@/lib/scan/card-match";

/**
 * Limiares da distância entre assinaturas (`artFingerprintDistance`), afinados
 * com as fotos reais de `tests/fixtures/scan-photos` contra o catálogo todo:
 * a carta certa fica a ≤ 15,3 e as cartas erradas mais parecidas a 15,5–23.
 */
/** Distância máxima para aceitar sozinha a carta mais parecida. */
export const ART_ACCEPT_DISTANCE = 16;
/** Folga mínima para a carta (com outro nome) mais parecida a seguir. */
export const ART_ACCEPT_MARGIN = 4;
/** Distância máxima para propor uma carta ao utilizador. */
export const ART_SUGGEST_DISTANCE = 22;
/** Impressões do mesmo nome até esta distância da melhor têm a mesma arte. */
export const SAME_ART_TOLERANCE = 1.5;
/** Quantas cartas diferentes se propõem quando não há certeza. */
export const MAX_SUGGESTIONS = 3;

export type ArtCandidate = {
  /** Nome base normalizado (sem «(Showcase)», etc.). */
  nameKey: string;
  /** Impressão mais parecida com este nome. */
  card: CatalogCard;
  distance: number;
  /** Impressões deste nome com a mesma arte (inclui `card`). */
  sameArt: CatalogCard[];
};

export type ArtRanking = {
  /** Um candidato por nome, do mais parecido para o menos (até `ART_SUGGEST_DISTANCE`). */
  candidates: ArtCandidate[];
  /** Distância da carta certa à 2.ª com outro nome (Infinity se não houver). */
  margin: number;
  /** Distância de cada impressão (só as que têm assinatura). */
  distanceById: Map<string, number>;
};

export function artConfidence(distance: number, margin: number): number {
  const closeness = Math.max(0, 1 - distance / (ART_SUGGEST_DISTANCE * 2));
  const separation = Math.min(1, margin / (ART_ACCEPT_MARGIN * 2));
  return Math.round((0.5 + 0.25 * closeness + 0.24 * separation) * 100) / 100;
}

export function isConfidentArtMatch(ranking: ArtRanking): boolean {
  const best = ranking.candidates[0];
  return (
    best !== undefined &&
    best.distance <= ART_ACCEPT_DISTANCE &&
    ranking.margin >= ART_ACCEPT_MARGIN
  );
}

/**
 * Ordena o catálogo pela parecença da arte com a carta fotografada. Devolve
 * `null` se o catálogo ainda não tiver assinaturas (sync por fazer).
 */
export function rankByArt(
  index: CatalogIndex,
  queries: ArtFingerprint[],
): ArtRanking | null {
  if (queries.length === 0 || index.artCards.length === 0) {
    return null;
  }

  const distanceById = new Map<string, number>();
  const byName = new Map<string, { card: CatalogCard; distance: number }[]>();
  for (const { card, fingerprint, nameKey } of index.artCards) {
    const distance = bestArtDistance(queries, fingerprint);
    distanceById.set(card.id, distance);
    const list = byName.get(nameKey) ?? [];
    list.push({ card, distance });
    byName.set(nameKey, list);
  }

  const groups = [...byName.entries()]
    .map(([nameKey, list]) => {
      const best = Math.min(...list.map((entry) => entry.distance));
      // Reimpressões com a mesma arte ficam praticamente à mesma distância: a
      // escolhida é a preferida do catálogo (set original, versão base).
      const sameArt = list
        .filter((entry) => entry.distance <= best + SAME_ART_TOLERANCE)
        .map((entry) => entry.card)
        .sort((a, b) => index.preferenceOf(b) - index.preferenceOf(a) || a.riftboundId.localeCompare(b.riftboundId));
      return { nameKey, card: sameArt[0], distance: best, sameArt };
    })
    .sort((a, b) => a.distance - b.distance);

  const margin = groups.length > 1 ? groups[1].distance - groups[0].distance : Infinity;
  return {
    candidates: groups.filter((group) => group.distance <= ART_SUGGEST_DISTANCE),
    margin,
    distanceById,
  };
}
