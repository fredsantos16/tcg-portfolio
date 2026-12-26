import { CARD_ASPECT_RATIO } from "@/lib/scan/grid-layout";

export type Point = { x: number; y: number };

/** Cantos de uma carta pela ordem: superior-esq., superior-dir., inferior-dir., inferior-esq. */
export type Quad = [Point, Point, Point, Point];

/** Troca o sentido do quadrilátero (180° no plano da carta) — alternativa de homografia. */
export function rotateQuad180(quad: Quad): Quad {
  return [quad[2], quad[3], quad[0], quad[1]];
}

/**
 * Margens (fração da carta) entre o bordo exterior e a moldura dourada interior,
 * medidas nas imagens oficiais 744×1039. Numa mesa escura a borda preta quase
 * desaparece e o contorno encontrado é muitas vezes o da moldura interior.
 */
export const INNER_FRAME_INSETS = { left: 0.058, right: 0.058, top: 0.042, bottom: 0.068 };

export type QuadCheckOptions = {
  /** Proporção mínima/máxima (lado curto ÷ lado comprido) aceite, já com perspetiva. */
  minAspect: number;
  maxAspect: number;
  /** Desvio máximo de cada ângulo interno em relação a 90°. */
  maxAngleDeviationDeg: number;
};

/**
 * Tolerância para uma carta fotografada de cima com pouca perspetiva (e capa).
 * Mais larga deixa passar a caixa de texto, a arte ou um mosaico da mesa.
 */
export const DEFAULT_QUAD_CHECK: QuadCheckOptions = {
  minAspect: CARD_ASPECT_RATIO * 0.88,
  maxAspect: CARD_ASPECT_RATIO * 1.1,
  maxAngleDeviationDeg: 12,
};

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function quadArea(quad: Quad): number {
  let sum = 0;
  for (let i = 0; i < 4; i++) {
    const a = quad[i];
    const b = quad[(i + 1) % 4];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

export function quadCentroid(quad: Quad): Point {
  return {
    x: (quad[0].x + quad[1].x + quad[2].x + quad[3].x) / 4,
    y: (quad[0].y + quad[1].y + quad[2].y + quad[3].y) / 4,
  };
}

/** Largura e altura médias (lados opostos) de um quadrilátero ordenado. */
export function quadSize(quad: Quad): { width: number; height: number } {
  return {
    width: (distance(quad[0], quad[1]) + distance(quad[3], quad[2])) / 2,
    height: (distance(quad[0], quad[3]) + distance(quad[1], quad[2])) / 2,
  };
}

function maxAngleDeviationDeg(quad: Quad): number {
  let worst = 0;
  for (let i = 0; i < 4; i++) {
    const prev = quad[(i + 3) % 4];
    const cur = quad[i];
    const next = quad[(i + 1) % 4];
    const v1 = { x: prev.x - cur.x, y: prev.y - cur.y };
    const v2 = { x: next.x - cur.x, y: next.y - cur.y };
    const cos =
      (v1.x * v2.x + v1.y * v2.y) / (Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y) || 1);
    const angle = (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
    worst = Math.max(worst, Math.abs(angle - 90));
  }
  return worst;
}

function isConvex(quad: Quad): boolean {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = quad[i];
    const b = quad[(i + 1) % 4];
    const c = quad[(i + 2) % 4];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (cross === 0) {
      return false;
    }
    const s = Math.sign(cross);
    if (sign !== 0 && s !== sign) {
      return false;
    }
    sign = s;
  }
  return true;
}

/**
 * Ordena 4 pontos no sentido dos ponteiros do relógio a partir do canto
 * superior-esquerdo e roda a ordem para que o lado de cima seja um lado curto
 * (carta ao alto). Uma carta virada 180° continua possível — o OCR trata disso.
 */
export function orderQuadCorners(points: Point[]): Quad {
  if (points.length !== 4) {
    throw new Error("Um quadrilátero precisa de exactamente 4 pontos.");
  }
  const cx = points.reduce((s, p) => s + p.x, 0) / 4;
  const cy = points.reduce((s, p) => s + p.y, 0) / 4;
  // Ângulo em coordenadas de ecrã (y para baixo): crescente = sentido horário.
  const sorted = [...points].sort(
    (a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx),
  );
  let start = 0;
  for (let i = 1; i < 4; i++) {
    if (sorted[i].x + sorted[i].y < sorted[start].x + sorted[start].y) {
      start = i;
    }
  }
  let quad = [0, 1, 2, 3].map((k) => sorted[(start + k) % 4]) as Quad;
  const { width, height } = quadSize(quad);
  if (width > height) {
    // Carta deitada na foto: o lado curto passa a ser o de cima.
    quad = [quad[3], quad[0], quad[1], quad[2]];
  }
  return quad;
}

export function isPlausibleCardQuad(
  quad: Quad,
  options: QuadCheckOptions = DEFAULT_QUAD_CHECK,
): boolean {
  if (!isConvex(quad)) {
    return false;
  }
  const { width, height } = quadSize(quad);
  if (width <= 0 || height <= 0) {
    return false;
  }
  const aspect = width / height;
  return (
    aspect >= options.minAspect &&
    aspect <= options.maxAspect &&
    maxAngleDeviationDeg(quad) <= options.maxAngleDeviationDeg
  );
}

/** Ponto dentro de um quadrilátero convexo. */
export function pointInQuad(point: Point, quad: Quad): boolean {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = quad[i];
    const b = quad[(i + 1) % 4];
    const cross = (b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x);
    if (cross === 0) {
      continue;
    }
    const s = Math.sign(cross);
    if (sign !== 0 && s !== sign) {
      return false;
    }
    sign = s;
  }
  return true;
}

/** Resolve um sistema linear pequeno (eliminação de Gauss com pivot parcial). */
function solveLinear(matrix: number[][], rhs: number[]): number[] {
  const n = rhs.length;
  const a = matrix.map((row, i) => [...row, rhs[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(a[r][col]) > Math.abs(a[pivot][col])) {
        pivot = r;
      }
    }
    if (Math.abs(a[pivot][col]) < 1e-12) {
      throw new Error("Homografia degenerada.");
    }
    [a[col], a[pivot]] = [a[pivot], a[col]];
    for (let r = 0; r < n; r++) {
      if (r === col) {
        continue;
      }
      const f = a[r][col] / a[col][col];
      for (let k = col; k <= n; k++) {
        a[r][k] -= f * a[col][k];
      }
    }
  }
  return a.map((row, i) => row[n] / row[i]);
}

/** Homografia 3×3 (h33 = 1) que leva os 4 pontos `from` para os 4 pontos `to`. */
export function computeHomography(from: Point[], to: Point[]): number[] {
  const m: number[][] = [];
  const v: number[] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = from[i];
    const { x: u, y: w } = to[i];
    m.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    v.push(u);
    m.push([0, 0, 0, x, y, 1, -w * x, -w * y]);
    v.push(w);
  }
  return [...solveLinear(m, v), 1];
}

export function applyHomography(h: number[], p: Point): Point {
  const d = h[6] * p.x + h[7] * p.y + h[8];
  return { x: (h[0] * p.x + h[1] * p.y + h[2]) / d, y: (h[3] * p.x + h[4] * p.y + h[5]) / d };
}

const UNIT_SQUARE: Point[] = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];

/** Converte um ponto em coordenadas normalizadas da carta (0–1) para a foto. */
export function cardPointToImage(quad: Quad, p: Point): Point {
  return applyHomography(computeHomography(UNIT_SQUARE, quad), p);
}

/**
 * A partir do contorno da moldura interior, calcula o contorno exterior da
 * carta (respeitando a perspetiva).
 */
export function expandInnerFrameToCard(
  inner: Quad,
  insets: typeof INNER_FRAME_INSETS = INNER_FRAME_INSETS,
): Quad {
  const innerRect: Point[] = [
    { x: insets.left, y: insets.top },
    { x: 1 - insets.right, y: insets.top },
    { x: 1 - insets.right, y: 1 - insets.bottom },
    { x: insets.left, y: 1 - insets.bottom },
  ];
  const h = computeHomography(innerRect, inner);
  return UNIT_SQUARE.map((p) => applyHomography(h, p)) as Quad;
}

/**
 * Divide um bloco de várias cartas encostadas numa grelha `rows × cols` de
 * cartas (interpolação bilinear dos cantos — suficiente para pouca perspetiva).
 */
export function splitQuadGrid(quad: Quad, rows: number, cols: number): Quad[] {
  const at = (u: number, v: number): Point => {
    const top = { x: quad[0].x + (quad[1].x - quad[0].x) * u, y: quad[0].y + (quad[1].y - quad[0].y) * u };
    const bottom = { x: quad[3].x + (quad[2].x - quad[3].x) * u, y: quad[3].y + (quad[2].y - quad[3].y) * u };
    return { x: top.x + (bottom.x - top.x) * v, y: top.y + (bottom.y - top.y) * v };
  };
  const out: Quad[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      out.push([
        at(c / cols, r / rows),
        at((c + 1) / cols, r / rows),
        at((c + 1) / cols, (r + 1) / rows),
        at(c / cols, (r + 1) / rows),
      ]);
    }
  }
  return out;
}

const BLOB_GRIDS: [number, number][] = [
  [2, 1],
  [3, 1],
  [2, 2],
  [3, 2],
  [2, 3],
  [1, 2],
  [1, 3],
];

/** Quadrilátero com ângulos perto de 90°, sem restrição de proporção. */
export function isRectangularQuad(quad: Quad, maxAngleDeviation = 18): boolean {
  return isConvex(quad) && maxAngleDeviationDeg(quad) <= maxAngleDeviation;
}

/**
 * Cartas encostadas aparecem como um só contorno. Se o bloco se dividir numa
 * grelha de células com proporção de carta, devolve essas células (a grelha
 * com menos cartas primeiro); senão `null`.
 */
export function splitBlobIntoCards(
  blob: Quad,
  options: QuadCheckOptions = DEFAULT_QUAD_CHECK,
): Quad[] | null {
  if (!isRectangularQuad(blob)) {
    return null;
  }
  const grids = [...BLOB_GRIDS].sort((a, b) => a[0] * a[1] - b[0] * b[1]);
  for (const [rows, cols] of grids) {
    const cells = splitQuadGrid(blob, rows, cols).map((cell) => orderQuadCorners(cell));
    if (cells.every((cell) => isPlausibleCardQuad(cell, options))) {
      return cells;
    }
  }
  return null;
}

/** Cantos de um rectângulo rodado (centro, tamanho, ângulo em graus — formato do `minAreaRect`). */
export function rotatedRectCorners(
  center: Point,
  size: { width: number; height: number },
  angleDeg: number,
): Point[] {
  const a = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const hw = size.width / 2;
  const hh = size.height / 2;
  return [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ].map(([dx, dy]) => ({ x: center.x + dx * cos - dy * sin, y: center.y + dx * sin + dy * cos }));
}

export function scaleQuad(quad: Quad, factor: number): Quad {
  return quad.map((p) => ({ x: p.x * factor, y: p.y * factor })) as Quad;
}

export function translateQuad(quad: Quad, dx: number, dy: number): Quad {
  return quad.map((p) => ({ x: p.x + dx, y: p.y + dy })) as Quad;
}

/**
 * Ordem de leitura: agrupa em filas pela altura do centro (tolerância de meia
 * carta) e ordena cada fila da esquerda para a direita.
 */
export function sortQuadsReadingOrder(quads: Quad[]): Quad[] {
  if (quads.length <= 1) {
    return [...quads];
  }
  const heights = quads.map((q) => quadSize(q).height).sort((a, b) => a - b);
  const tolerance = heights[Math.floor(heights.length / 2)] / 2;
  const items = quads
    .map((quad) => ({ quad, c: quadCentroid(quad) }))
    .sort((a, b) => a.c.y - b.c.y);
  const rows: (typeof items)[] = [];
  for (const item of items) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(item.c.y - row[0].c.y) <= tolerance) {
      row.push(item);
    } else {
      rows.push([item]);
    }
  }
  return rows.flatMap((row) => row.sort((a, b) => a.c.x - b.c.x).map((i) => i.quad));
}

/** Diferença de pontuação até à qual um contorno que contém outro lhe ganha. */
const NESTED_SCORE_MARGIN = 0.5;
/**
 * Um contorno claramente maior (a moldura interior tem ≈79% da área da carta)
 * ganha com a margem toda; contornos quase iguais — a mesma carta com um canto
 * esticado por uma ruga ou sombra — decidem-se quase só pela pontuação.
 */
const NESTED_MAX_AREA_RATIO = 0.88;
/** Margem para contornos quase iguais: só ganha o maior se estiver praticamente empatado. */
const NEAR_DUPLICATE_SCORE_MARGIN = 0.2;

/** Candidato a carta com a pontuação da verificação de conteúdo (mais alta = melhor). */
export type ScoredQuad = { quad: Quad; score: number };

/**
 * Escolhe cartas sem repetições entre candidatos já verificados:
 * 1. um candidato que contém duas ou mais cartas disjuntas mais pequenas é um
 *    bloco (tapete, cartas encostadas) e é descartado;
 * 2. entre candidatos sobrepostos fica o de melhor pontuação — não
 *    simplesmente o maior, que pode ser carta + sombra/mesa; mas se o maior
 *    contém o outro e a pontuação é quase igual, fica o maior (carta inteira
 *    em vez de uma zona dela).
 */
export function selectCardQuads(candidates: ScoredQuad[], maxCards: number): Quad[] {
  const items = candidates.map(({ quad, score }) => ({
    quad,
    score,
    area: quadArea(quad),
    c: quadCentroid(quad),
  }));

  const isGroup = items.map((outer, i) => {
    const inside = items
      .filter(
        (inner, j) =>
          j !== i &&
          inner.area <= outer.area * 0.6 &&
          inner.area >= outer.area * 0.12 &&
          pointInQuad(inner.c, outer.quad),
      )
      .sort((a, b) => b.area - a.area);
    // Conta só cartas disjuntas (a moldura interior de uma mesma carta não conta).
    const disjoint: typeof inside = [];
    for (const item of inside) {
      if (!disjoint.some((d) => pointInQuad(item.c, d.quad) || pointInQuad(d.c, item.quad))) {
        disjoint.push(item);
      }
    }
    return disjoint.length >= 2;
  });

  const ranked = items
    .filter((_, i) => !isGroup[i])
    .sort((a, b) => b.score - a.score || b.area - a.area);
  const kept: typeof ranked = [];
  for (const item of ranked) {
    const overlapping = kept.findIndex((k) => pointInQuad(item.c, k.quad) || pointInQuad(k.c, item.quad));
    if (overlapping === -1) {
      kept.push(item);
      continue;
    }
    // Uma zona da carta (arte, faixa + texto) pode pontuar um pouco melhor do
    // que a carta inteira: quase empatados, ganha o contorno que contém o outro.
    const current = kept[overlapping];
    const encloses = item.area > current.area && pointInQuad(current.c, item.quad);
    const margin =
      current.area <= item.area * NESTED_MAX_AREA_RATIO ? NESTED_SCORE_MARGIN : NEAR_DUPLICATE_SCORE_MARGIN;
    if (encloses && item.score >= current.score - margin) {
      kept[overlapping] = item;
    }
  }
  return kept.slice(0, maxCards).map((k) => k.quad);
}
