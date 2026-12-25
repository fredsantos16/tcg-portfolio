/**
 * Guias de enquadramento do scan (Mesa 2×3 e carta única), em coordenadas
 * normalizadas (0–1) relativas à caixa de pré-visualização que o utilizador vê.
 */

export const TABLE_GRID_ROWS = 2 as const;
export const TABLE_GRID_COLS = 3 as const;
export const TABLE_GRID_SLOTS = TABLE_GRID_ROWS * TABLE_GRID_COLS;

/** Proporção largura/altura de uma carta Riftbound (imagens oficiais 744×1039). */
export const CARD_ASPECT_RATIO = 744 / 1039;

/** Proporção (largura/altura) da caixa de pré-visualização da Mesa 2×3. */
export const TABLE_PREVIEW_ASPECT_RATIO = 1;

/** Proporção (largura/altura) da caixa de pré-visualização da câmara carta a carta. */
export const SINGLE_CARD_PREVIEW_ASPECT_RATIO = 3 / 4;

export type NormalizedRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type CardGuideLayoutOptions = {
  rows: number;
  cols: number;
  /** Largura/altura da caixa onde a grelha é desenhada. */
  containerAspectRatio: number;
  /** Largura/altura de cada célula (por defeito, a de uma carta). */
  cellAspectRatio?: number;
  /** Margem mínima em cada lado, como fração do lado mais curto da caixa. */
  paddingRatio?: number;
  /** Espaço entre células, como fração da largura de uma célula. */
  gapRatio?: number;
};

/**
 * Calcula a maior grelha de células com a proporção de uma carta que cabe na
 * caixa, centrada. Devolve os rectângulos em ordem linha-major
 * (cima-esquerda → cima-direita → baixo…).
 */
export function computeCardGuideLayout({
  rows,
  cols,
  containerAspectRatio,
  cellAspectRatio = CARD_ASPECT_RATIO,
  paddingRatio = 0.04,
  gapRatio = 0.08,
}: CardGuideLayoutOptions): NormalizedRect[] {
  if (rows < 1 || cols < 1 || containerAspectRatio <= 0 || cellAspectRatio <= 0) {
    throw new Error("Parâmetros de grelha inválidos.");
  }

  // Trabalha num espaço com altura 1 e largura = containerAspectRatio.
  const boxW = containerAspectRatio;
  const boxH = 1;
  const pad = paddingRatio * Math.min(boxW, boxH);
  const availW = boxW - pad * 2;
  const availH = boxH - pad * 2;

  // Largura total = cols·cw + (cols−1)·gap·cw ; altura = rows·ch + (rows−1)·gap·cw
  const widthUnits = cols + (cols - 1) * gapRatio;
  const heightUnitsPerCw = rows / cellAspectRatio + (rows - 1) * gapRatio;
  const cellW = Math.min(availW / widthUnits, availH / heightUnitsPerCw);
  const cellH = cellW / cellAspectRatio;
  const gap = cellW * gapRatio;

  const gridW = cols * cellW + (cols - 1) * gap;
  const gridH = rows * cellH + (rows - 1) * gap;
  const originX = (boxW - gridW) / 2;
  const originY = (boxH - gridH) / 2;

  const rects: NormalizedRect[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      rects.push({
        x: (originX + col * (cellW + gap)) / boxW,
        y: (originY + row * (cellH + gap)) / boxH,
        width: cellW / boxW,
        height: cellH / boxH,
      });
    }
  }
  return rects;
}

export function computeTableGridCells(
  containerAspectRatio: number = TABLE_PREVIEW_ASPECT_RATIO,
): NormalizedRect[] {
  return computeCardGuideLayout({
    rows: TABLE_GRID_ROWS,
    cols: TABLE_GRID_COLS,
    containerAspectRatio,
  });
}

export function computeSingleCardGuide(
  containerAspectRatio: number = SINGLE_CARD_PREVIEW_ASPECT_RATIO,
): NormalizedRect {
  return computeCardGuideLayout({
    rows: 1,
    cols: 1,
    containerAspectRatio,
    paddingRatio: 0.08,
  })[0];
}

/** Converte um rectângulo normalizado em estilos CSS percentuais. */
export function rectToPercentStyle(rect: NormalizedRect): {
  left: string;
  top: string;
  width: string;
  height: string;
} {
  const pct = (v: number) => `${(v * 100).toFixed(4)}%`;
  return {
    left: pct(rect.x),
    top: pct(rect.y),
    width: pct(rect.width),
    height: pct(rect.height),
  };
}
