/** Grelha guiada 2×3 para foto de mesa (coordenadas normalizadas 0–1). */

export const TABLE_GRID_ROWS = 2 as const;
export const TABLE_GRID_COLS = 3 as const;
export const TABLE_GRID_SLOTS = TABLE_GRID_ROWS * TABLE_GRID_COLS;

export type NormalizedRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type GridLayoutOptions = {
  /** Margem em relação à largura/altura total da imagem (ex.: 0.06 = 6%). */
  paddingRatio: number;
  /** Espaço entre células, em fração da dimensão útil (horizontal para colunas). */
  gapRatio: number;
};

export const DEFAULT_TABLE_GRID_LAYOUT: GridLayoutOptions = {
  paddingRatio: 0.05,
  gapRatio: 0.025,
};

/**
 * Devolve 6 rectângulos (linha-major: cima-esquerda → cima-direita → baixo…).
 */
export function computeTableGridCells(
  options: GridLayoutOptions = DEFAULT_TABLE_GRID_LAYOUT,
): NormalizedRect[] {
  const { paddingRatio, gapRatio } = options;
  const innerW = 1 - paddingRatio * 2;
  const innerH = 1 - paddingRatio * 2;
  const gapX = gapRatio * innerW;
  const gapY = gapRatio * innerH;
  const cellW = (innerW - gapX * (TABLE_GRID_COLS - 1)) / TABLE_GRID_COLS;
  const cellH = (innerH - gapY * (TABLE_GRID_ROWS - 1)) / TABLE_GRID_ROWS;

  const cells: NormalizedRect[] = [];
  for (let row = 0; row < TABLE_GRID_ROWS; row++) {
    for (let col = 0; col < TABLE_GRID_COLS; col++) {
      cells.push({
        x: paddingRatio + col * (cellW + gapX),
        y: paddingRatio + row * (cellH + gapY),
        width: cellW,
        height: cellH,
      });
    }
  }
  return cells;
}

export function normalizedRectToPixels(
  rect: NormalizedRect,
  imageWidth: number,
  imageHeight: number,
): { sx: number; sy: number; sw: number; sh: number } {
  return {
    sx: Math.round(rect.x * imageWidth),
    sy: Math.round(rect.y * imageHeight),
    sw: Math.max(1, Math.round(rect.width * imageWidth)),
    sh: Math.max(1, Math.round(rect.height * imageHeight)),
  };
}