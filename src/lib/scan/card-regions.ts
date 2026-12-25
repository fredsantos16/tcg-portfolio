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
