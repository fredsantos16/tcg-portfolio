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

/** Variáveis CSS com o tamanho medido da moldura portrait. */
export const CARD_ART_FRAME_WIDTH_VAR = "--card-art-frame-w";
export const CARD_ART_FRAME_HEIGHT_VAR = "--card-art-frame-h";

/**
 * Depois de rodar 90°, a largura da imagem passa a ser a altura da moldura
 * e a altura da imagem passa a ser a largura da moldura. Sem esta troca a
 * arte landscape fica numa faixa estreita e a moldura corta o resto.
 */
export function rotatedCardArtBox(
  frameWidth: number,
  frameHeight: number,
): { width: number; height: number } {
  return { width: frameHeight, height: frameWidth };
}

/**
 * Tamanho da moldura para o CSS da arte rodada. Sem medidas válidas o CSS
 * recua para unidades do contentor (`cqh` / `cqw`).
 */
export function cardArtFrameSizeVars(
  frameWidth: number,
  frameHeight: number,
): Record<string, string> | undefined {
  if (!(frameWidth > 0 && frameHeight > 0)) {
    return undefined;
  }
  return {
    [CARD_ART_FRAME_WIDTH_VAR]: `${frameWidth}px`,
    [CARD_ART_FRAME_HEIGHT_VAR]: `${frameHeight}px`,
  };
}

/**
 * Estilos inline da `<img>` rodada. O Next.js `fill` prende a imagem com
 * `left/top/right/bottom: 0` e `width/height: 100%`; estes valores ganham
 * a essa base e centram a caixa já com os lados trocados.
 */
export function rotatedCardArtImageStyle(
  frameWidth: number,
  frameHeight: number,
): {
  position: "absolute";
  inset: "auto";
  left: "50%";
  top: "50%";
  right: "auto";
  bottom: "auto";
  width: number | string;
  height: number | string;
  maxWidth: "none";
  maxHeight: "none";
  objectFit: "contain";
  transform: string;
  transformOrigin: "center center";
} {
  const measured = frameWidth > 0 && frameHeight > 0;
  const box = measured
    ? rotatedCardArtBox(frameWidth, frameHeight)
    : { width: "100cqh", height: "100cqw" };
  return {
    position: "absolute",
    inset: "auto",
    left: "50%",
    top: "50%",
    right: "auto",
    bottom: "auto",
    width: box.width,
    height: box.height,
    maxWidth: "none",
    maxHeight: "none",
    objectFit: "contain",
    transform: `translate(-50%, -50%) rotate(${BATTLEFIELD_ROTATION_DEG}deg)`,
    transformOrigin: "center center",
  };
}
