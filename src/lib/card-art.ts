/**
 * Battlefields Riftbound são cartas landscape (imagens oficiais 1038×744).
 * A UI mantém molduras ao alto; a arte landscape roda 90° no sentido dos
 * ponteiros do relógio para a carta inteira caber sem recorte.
 */

export const BATTLEFIELD_CARD_TYPE = "Battlefield";

/** Rotação CSS/sharp: 90° no sentido dos ponteiros do relógio. */
export const BATTLEFIELD_ROTATION_DEG = 90;

export function isBattlefieldCardType(cardType: string | null | undefined): boolean {
  return cardType?.trim().toLowerCase() === BATTLEFIELD_CARD_TYPE.toLowerCase();
}

/** Imagem mais larga do que alta — o formato oficial dos battlefields. */
export function isLandscapeImageSize(width: number, height: number): boolean {
  return width > 0 && height > 0 && width > height;
}

/**
 * Roda a arte landscape. Alguns battlefields (ex.: SFD) já vêm portrait
 * 744×1039 — esses não rodam. Sem dimensões, o tipo Battlefield assume
 * landscape (caso OGN); ao carregar a imagem, a proporção manda.
 * Cartas portrait normais nunca rodam.
 */
export function shouldRotateCardArt(input: {
  cardType?: string | null;
  width?: number | null;
  height?: number | null;
}): boolean {
  if (typeof input.width === "number" && typeof input.height === "number") {
    return isLandscapeImageSize(input.width, input.height);
  }
  return isBattlefieldCardType(input.cardType);
}
