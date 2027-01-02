/**
 * Versões a mostrar no Scan: impressões do mesmo set e promos da mesma carta.
 * Promo segue o filtro da Coleção (`rarity` = Promo).
 */

export type CardVersionFields = {
  id: string;
  setCode: string;
  rarity?: string | null;
  collectorNumber?: number | null;
};

export function isPromoRarity(rarity: string | null | undefined): boolean {
  return (rarity ?? "").trim().toLowerCase() === "promo";
}

/**
 * Inclui a impressão actual, as outras do mesmo set, e as promos da carta.
 * Se a actual já é promo, inclui também a impressão original com o mesmo
 * número, para se poder voltar à versão normal.
 */
export function isScanCardVersion(
  current: CardVersionFields,
  candidate: CardVersionFields,
): boolean {
  if (candidate.id === current.id) {
    return true;
  }
  if (candidate.setCode.trim().toUpperCase() === current.setCode.trim().toUpperCase()) {
    return true;
  }
  if (isPromoRarity(candidate.rarity)) {
    return true;
  }
  if (
    isPromoRarity(current.rarity) &&
    typeof current.collectorNumber === "number" &&
    candidate.collectorNumber === current.collectorNumber
  ) {
    return true;
  }
  return false;
}

export function filterScanCardVersions<T extends CardVersionFields>(
  current: CardVersionFields,
  candidates: readonly T[],
): T[] {
  return candidates.filter((candidate) => isScanCardVersion(current, candidate));
}
