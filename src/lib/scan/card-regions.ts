import type { NormalizedRect } from "@/lib/scan/grid-layout";

/**
 * Zonas de texto dentro de uma carta Riftbound (frame normal), em fração da
 * carta recortada. Medidas nas imagens oficiais 744×1039, com folga para
 * cartas que não enchem o contorno, sleeves e pequenas rotações:
 * - faixa do nome: y ≈ 545–650 px (inclui o subtítulo dos campeões);
 * - número de coleção «OGN • 124/298»: canto inferior esquerdo, y ≈ 975–1005 px,
 *   na mesma posição também nas cartas full-art.
 */
export const NAME_BANNER_REGION: NormalizedRect = {
  x: 0.07,
  y: 0.505,
  width: 0.75,
  height: 0.16,
};

/**
 * Janelas tentadas por ordem para o número: a primeira para cartas que enchem
 * o contorno, a segunda para cartas mais pequenas/afastadas (texto mais acima).
 */
export const COLLECTOR_NUMBER_REGIONS: readonly NormalizedRect[] = [
  { x: 0.02, y: 0.915, width: 0.36, height: 0.08 },
  { x: 0.03, y: 0.88, width: 0.38, height: 0.08 },
];

/**
 * Zonas de um battlefield landscape (imagens oficiais 1038×744), usadas
 * depois de rodar a foto vertical 90° para a carta ficar deitada como no
 * catálogo. Medidas em Targon's Peak e The Candlelit Sanctum.
 */
export const BATTLEFIELD_NAME_REGION: NormalizedRect = {
  x: 0.08,
  y: 0.69,
  width: 0.84,
  height: 0.08,
};

export const BATTLEFIELD_NUMBER_REGIONS: readonly NormalizedRect[] = [
  { x: 0.02, y: 0.9, width: 0.3, height: 0.08 },
  { x: 0.03, y: 0.88, width: 0.34, height: 0.08 },
];

/** Texto das regras legível (faixa de baixo) num battlefield landscape. */
export const BATTLEFIELD_RULES_REGION: NormalizedRect = {
  x: 0.06,
  y: 0.78,
  width: 0.88,
  height: 0.13,
};
