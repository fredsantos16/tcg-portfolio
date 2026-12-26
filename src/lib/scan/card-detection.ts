import type { Mat } from "@techstark/opencv-js";
import { detectCardOrientation } from "@/lib/scan/card-orientation";
import {
  expandInnerFrameToCard,
  INNER_FRAME_INSETS,
  isPlausibleCardQuad,
  orderQuadCorners,
  type Point,
  pointInQuad,
  type Quad,
  quadArea,
  quadCentroid,
  quadSize,
  rotatedRectCorners,
  type ScoredQuad,
  scaleQuad,
  selectCardQuads,
  sortQuadsReadingOrder,
  splitBlobIntoCards,
  splitQuadGrid,
} from "@/lib/scan/card-quad";
import { CARD_ASPECT_RATIO } from "@/lib/scan/grid-layout";
import type { OpenCv } from "@/lib/scan/opencv-loader";

/** Imagem RGBA (mesma forma que `ImageData`, também disponível em Node para os testes). */
export type RgbaImage = { data: Uint8ClampedArray; width: number; height: number };

export type CardDetectionOptions = {
  maxCards: number;
  /** Área mínima/máxima de uma carta, em fração da imagem. */
  minCardAreaFraction: number;
  maxCardAreaFraction: number;
  /** A deteção corre numa cópia reduzida (lado maior em px). */
  workingLongSide: number;
  /** Os lados de cada carta são afinados numa cópia maior (lado maior em px). */
  refineLongSide: number;
};

export const TABLE_PHOTO_DETECTION: CardDetectionOptions = {
  maxCards: 6,
  minCardAreaFraction: 0.012,
  maxCardAreaFraction: 0.4,
  workingLongSide: 800,
  refineLongSide: 1600,
};

export const SINGLE_CARD_DETECTION: CardDetectionOptions = {
  maxCards: 3,
  minCardAreaFraction: 0.12,
  maxCardAreaFraction: 0.98,
  workingLongSide: 480,
  refineLongSide: 960,
};

/**
 * Tamanhos do filtro de mediana, em fração do lado maior da imagem de trabalho.
 * Apagam a textura da mesa (tecido, grão, mosaicos) e mantêm o contorno das cartas.
 */
const MEDIAN_BLUR_FRACTIONS = [1 / 120, 1 / 70];
/** Desvio do desfoque usado para estimar a iluminação (fração do lado maior). */
const ILLUMINATION_SIGMA_FRACTION = 1 / 24;
const FIXED_CANNY_THRESHOLDS: [number, number] = [20, 60];

const APPROX_EPSILON_RATIO = 0.02;
const MIN_HULL_FILL_FOR_RECT = 0.85;
/** Contorno que preenche menos do que isto do seu invólucro tem um espigão (ruga, sombra). */
const SPUR_MAX_HULL_FILL = 0.97;
/** Abertura que corta espigões: fração do lado menor do contorno. */
const SPUR_OPENING_FRACTION = 0.08;
/** O corte só pode tirar uma ponta: a carta mantém pelo menos esta fração da área. */
const SPUR_MIN_AREA_KEPT = 0.8;

/**
 * Verificação do conteúdo de cada candidato. Uma carta tem muito detalhe no
 * interior, um contorno visível nos 4 lados e uma borda diferente da mesa à
 * volta; um mosaico da mesa, uma sombra ou a caixa de texto falham pelo menos
 * um destes critérios.
 */
const VERIFY = {
  /** Desvio padrão mínimo do cinzento no interior (0–255). */
  minInteriorStdDev: 26,
  /** Fração mínima de cada lado coberta por arestas (o pior dos 4 lados). */
  minSideEdgeSupport: 0.55,
  /** Diferença mínima de cinzento entre a borda da carta e a mesa logo ao lado. */
  minBorderContrast: 16,
  /** Anéis (fator de escala a partir do centro) usados para a borda e a mesa. */
  innerRingScale: 0.97,
  outerRingScale: 1.05,
  /** Fração mínima do anel exterior que cai dentro da imagem para contar o contraste. */
  minOuterRingCoverage: 0.4,
  /** Distância (px) a que uma aresta ainda conta como «em cima» do lado. */
  edgeSearchRadius: 2,
};

/**
 * Afinação dos lados: procura a aresta exterior (mais clara para fora) até
 * estas frações do lado curto, para dentro e para fora. Numa mesa escura o
 * contorno detetado fica muitas vezes junto à moldura interior, por isso
 * procura-se mais longe para fora.
 */
const REFINE_INWARD_FRACTION = 0.02;
const REFINE_OUTWARD_FRACTION = 0.08;
const REFINE_SAMPLES_PER_SIDE = 40;
const REFINE_MIN_POINTS = 12;
/** Ajuste robusto: rondas de descarte e limite do resíduo (px, ou múltiplo da mediana). */
const REFINE_TRIM_ROUNDS = 2;
const REFINE_MIN_RESIDUAL_LIMIT = 1;
const REFINE_RESIDUAL_MEDIAN_FACTOR = 2.5;
/** Um lado afinado não pode rodar mais do que isto face ao contorno detetado. */
const REFINE_MAX_SIDE_ROTATION_DEG = 8;

/** Borda mais escura que o miolo ⇒ contorno exterior; senão é a moldura interior. */
const OUTER_BORDER_DARKNESS_RATIO = 0.62;
/** Anel (escala a partir do centro) dentro do contorno expandido, sobre a borda preta da carta. */
const EXPANDED_BORDER_RING_SCALE = 0.975;
/** Quanto mais escura que a mesa tem de ser a borda acrescentada ao expandir a moldura. */
const MIN_EXPANDED_BORDER_CONTRAST = 12;
/** Faixa acrescentada «quase preta» (fração do miolo): expande mesmo sem mesa clara à volta. */
const NEAR_BLACK_BORDER_RATIO = 0.3;
/** Largura (px) da miniatura usada para decidir a orientação da carta. */
const ORIENTATION_PREVIEW_WIDTH = 48;
/** Um contorno com ≈2× a área mediana das cartas é um par de cartas encostadas. */
const PAIR_AREA_RATIO = { min: 1.65, max: 2.5 };

function oddKernel(size: number): number {
  const k = Math.max(3, Math.round(size));
  return k % 2 === 0 ? k + 1 : k;
}

function readPoints(mat: Mat): Point[] {
  const points: Point[] = [];
  for (let i = 0; i < mat.rows; i++) {
    points.push({ x: mat.data32S[i * 2], y: mat.data32S[i * 2 + 1] });
  }
  return points;
}

/** Quadrilátero de um contorno: polígono aproximado, ou rectângulo mínimo se o contorno o preencher. */
function contourToQuad(cv: OpenCv, contour: Mat): Quad | null {
  const hull = new cv.Mat();
  const approx = new cv.Mat();
  try {
    cv.convexHull(contour, hull, false, true);
    const perimeter = cv.arcLength(hull, true);
    cv.approxPolyDP(hull, approx, APPROX_EPSILON_RATIO * perimeter, true);
    if (approx.rows === 4) {
      return orderQuadCorners(readPoints(approx));
    }
    const rect = cv.minAreaRect(hull);
    const rectArea = rect.size.width * rect.size.height;
    if (rectArea <= 0 || cv.contourArea(hull) / rectArea < MIN_HULL_FILL_FOR_RECT) {
      return null;
    }
    return orderQuadCorners(rotatedRectCorners(rect.center, rect.size, rect.angle));
  } finally {
    hull.delete();
    approx.delete();
  }
}

/**
 * Uma ruga do pano ou uma sombra encostada a um canto da carta cola-se ao
 * contorno como um «espigão» fino, e o invólucro convexo estica a carta até
 * lá. Uma abertura morfológica da região preenchida corta esses espigões.
 */
function despurredContourQuad(cv: OpenCv, contour: Mat, imageWidth: number, imageHeight: number): Quad | null {
  const bounds = cv.boundingRect(contour);
  const kernelSize = oddKernel(Math.min(bounds.width, bounds.height) * SPUR_OPENING_FRACTION);
  const pad = kernelSize;
  const left = Math.max(0, bounds.x - pad);
  const top = Math.max(0, bounds.y - pad);
  const width = Math.min(imageWidth, bounds.x + bounds.width + pad) - left;
  const height = Math.min(imageHeight, bounds.y + bounds.height + pad) - top;
  const mask = cv.Mat.zeros(height, width, cv.CV_8UC1);
  const single = new cv.MatVector();
  const kernel = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(kernelSize, kernelSize));
  const opened = new cv.MatVector();
  const hierarchy = new cv.Mat();
  try {
    single.push_back(contour);
    cv.drawContours(mask, single, 0, new cv.Scalar(255), cv.FILLED, cv.LINE_8, hierarchy, 0, new cv.Point(-left, -top));
    cv.morphologyEx(mask, mask, cv.MORPH_OPEN, kernel);
    cv.findContours(mask, opened, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
    let largest: Mat | null = null;
    let largestArea = 0;
    for (let i = 0; i < opened.size(); i++) {
      const candidate = opened.get(i);
      const area = cv.contourArea(candidate);
      if (area > largestArea) {
        largest?.delete();
        largest = candidate;
        largestArea = area;
      } else {
        candidate.delete();
      }
    }
    if (!largest) {
      return null;
    }
    const quad = contourToQuad(cv, largest);
    largest.delete();
    return quad ? (quad.map((p) => ({ x: p.x + left, y: p.y + top })) as Quad) : null;
  } finally {
    mask.delete();
    single.delete();
    kernel.delete();
    opened.delete();
    hierarchy.delete();
  }
}

/** Fração do contorno que preenche o invólucro convexo: abaixo disto há um espigão. */
function contourHullFill(cv: OpenCv, contour: Mat): number {
  const hull = new cv.Mat();
  try {
    cv.convexHull(contour, hull, false, true);
    const hullArea = cv.contourArea(hull);
    return hullArea > 0 ? cv.contourArea(contour) / hullArea : 0;
  } finally {
    hull.delete();
  }
}

/** Canais onde se procuram contornos: cinzento, saturação e cinzento com a iluminação compensada. */
function buildChannels(cv: OpenCv, rgba: Mat, gray: Mat): Mat[] {
  const rgb = new cv.Mat();
  const hsv = new cv.Mat();
  const planes = new cv.MatVector();
  const background = new cv.Mat();
  const flattened = new cv.Mat();
  try {
    // Sombras e mesa são cinzentas; a arte e a moldura das cartas têm cor.
    cv.cvtColor(rgba, rgb, cv.COLOR_RGBA2RGB);
    cv.cvtColor(rgb, hsv, cv.COLOR_RGB2HSV);
    cv.split(hsv, planes);
    const saturation = planes.get(1).clone();
    // Dividir pela iluminação local (desfoque forte) atenua sombras e luz desigual.
    const sigma = Math.max(gray.cols, gray.rows) * ILLUMINATION_SIGMA_FRACTION;
    cv.GaussianBlur(gray, background, new cv.Size(0, 0), sigma);
    cv.divide(gray, background, flattened, 128);
    return [gray.clone(), saturation, flattened.clone()];
  } finally {
    rgb.delete();
    hsv.delete();
    planes.delete();
    background.delete();
    flattened.delete();
  }
}

/** Candidato: um contorno e, se houver, versões alternativas do mesmo (fica a melhor). */
type CandidateGroup = Quad[];

function collectFromEdges(
  cv: OpenCv,
  edges: Mat,
  minArea: number,
  maxArea: number,
  out: CandidateGroup[],
): void {
  const contours = new cv.MatVector();
  const hierarchy = new cv.Mat();
  try {
    cv.findContours(edges, contours, hierarchy, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);
    for (let i = 0; i < contours.size(); i++) {
      const contour = contours.get(i);
      try {
        if (cv.contourArea(contour) < minArea * 0.5) {
          continue;
        }
        const quad = contourToQuad(cv, contour);
        if (!quad) {
          continue;
        }
        const area = quadArea(quad);
        if (area >= minArea && area <= maxArea && isPlausibleCardQuad(quad)) {
          // A versão sem espigão é só uma alternativa ao próprio contorno: fica a que pontuar melhor.
          const despurred =
            contourHullFill(cv, contour) < SPUR_MAX_HULL_FILL
              ? despurredContourQuad(cv, contour, edges.cols, edges.rows)
              : null;
          const despurredArea = despurred ? quadArea(despurred) : 0;
          const keepsCard =
            despurred !== null &&
            despurredArea >= area * SPUR_MIN_AREA_KEPT &&
            despurredArea >= minArea &&
            isPlausibleCardQuad(despurred);
          out.push(keepsCard ? [quad, despurred] : [quad]);
        } else if (area > minArea * 2 && area <= maxArea * 6) {
          // Cartas encostadas formam um só contorno; as células também são verificadas.
          const cells = splitBlobIntoCards(quad);
          if (cells?.every((c) => quadArea(c) >= minArea && quadArea(c) <= maxArea)) {
            out.push(...cells.map((cell) => [cell]));
          }
        }
      } finally {
        contour.delete();
      }
    }
  } finally {
    contours.delete();
    hierarchy.delete();
  }
}

/**
 * Corre o Canny em cada canal (com 2 desfoques e 2 pares de limiares), junta
 * todas as arestas num só mapa (usado na verificação) e recolhe candidatos.
 */
function collectCandidates(
  cv: OpenCv,
  channels: Mat[],
  minArea: number,
  maxArea: number,
  edgeUnion: Mat,
): CandidateGroup[] {
  const candidates: CandidateGroup[] = [];
  const longSide = Math.max(edgeUnion.cols, edgeUnion.rows);
  const blurred = new cv.Mat();
  const otsuScratch = new cv.Mat();
  const edges = new cv.Mat();
  const dilated = new cv.Mat();
  const kernel = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, 3));
  try {
    for (const channel of channels) {
      for (const fraction of MEDIAN_BLUR_FRACTIONS) {
        cv.medianBlur(channel, blurred, oddKernel(longSide * fraction));
        const otsu = cv.threshold(blurred, otsuScratch, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU);
        const thresholds: [number, number][] = [[otsu * 0.5, otsu], FIXED_CANNY_THRESHOLDS];
        for (const [low, high] of thresholds) {
          cv.Canny(blurred, edges, low, high);
          cv.bitwise_or(edgeUnion, edges, edgeUnion);
          cv.dilate(edges, dilated, kernel);
          collectFromEdges(cv, dilated, minArea, maxArea, candidates);
        }
      }
    }
    return candidates;
  } finally {
    blurred.delete();
    otsuScratch.delete();
    edges.delete();
    dilated.delete();
    kernel.delete();
  }
}

function scaleAboutCenter(quad: Quad, factor: number): Quad {
  const c = quadCentroid(quad);
  return quad.map((p) => ({
    x: c.x + (p.x - c.x) * factor,
    y: c.y + (p.y - c.y) * factor,
  })) as Quad;
}

/** Média do cinzento ao longo de um anel (o contorno escalado) e a fração amostrada dentro da imagem. */
function ringMean(gray: Mat, quad: Quad, factor: number): { mean: number; coverage: number } {
  const ring = scaleAboutCenter(quad, factor);
  let sum = 0;
  let inside = 0;
  let total = 0;
  for (let side = 0; side < 4; side++) {
    const a = ring[side];
    const b = ring[(side + 1) % 4];
    for (let t = 0.1; t <= 0.9; t += 0.02) {
      total += 1;
      const x = Math.round(a.x + (b.x - a.x) * t);
      const y = Math.round(a.y + (b.y - a.y) * t);
      if (x >= 0 && y >= 0 && x < gray.cols && y < gray.rows) {
        sum += gray.ucharPtr(y, x)[0];
        inside += 1;
      }
    }
  }
  return { mean: inside ? sum / inside : Number.NaN, coverage: inside / total };
}

/** Fração do pior lado do contorno que tem uma aresta por perto. */
function worstSideEdgeSupport(edges: Mat, quad: Quad): number {
  const r = VERIFY.edgeSearchRadius;
  let worst = 1;
  for (let side = 0; side < 4; side++) {
    const a = quad[side];
    const b = quad[(side + 1) % 4];
    let hits = 0;
    let samples = 0;
    for (let t = 0.08; t <= 0.92; t += 0.02) {
      samples += 1;
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t;
      let found = false;
      for (let dy = -r; dy <= r && !found; dy++) {
        for (let dx = -r; dx <= r && !found; dx++) {
          const xx = Math.round(x + dx);
          const yy = Math.round(y + dy);
          found = xx >= 0 && yy >= 0 && xx < edges.cols && yy < edges.rows && edges.ucharPtr(yy, xx)[0] > 0;
        }
      }
      if (found) {
        hits += 1;
      }
    }
    worst = Math.min(worst, hits / samples);
  }
  return worst;
}

function quadToMat(cv: OpenCv, quad: Quad): Mat {
  return cv.matFromArray(
    4,
    1,
    cv.CV_32FC2,
    quad.flatMap((p) => [p.x, p.y]),
  );
}

function warpGray(cv: OpenCv, gray: Mat, quad: Quad, width: number, height: number): Mat {
  const srcPts = quadToMat(cv, quad);
  const dstPts = quadToMat(cv, [
    { x: 0, y: 0 },
    { x: width, y: 0 },
    { x: width, y: height },
    { x: 0, y: height },
  ]);
  const m = cv.getPerspectiveTransform(srcPts, dstPts);
  const out = new cv.Mat();
  try {
    cv.warpPerspective(gray, out, m, new cv.Size(width, height), cv.INTER_LINEAR, cv.BORDER_REPLICATE);
    return out;
  } finally {
    srcPts.delete();
    dstPts.delete();
    m.delete();
  }
}

/** Desvio padrão do cinzento no interior da carta rectificada em ponto pequeno. */
function interiorStdDev(cv: OpenCv, gray: Mat, quad: Quad): number {
  const w = 48;
  const h = Math.round(w / CARD_ASPECT_RATIO);
  const warped = warpGray(cv, gray, quad, w, h);
  const interior = warped.roi(new cv.Rect(6, 6, w - 12, h - 12));
  const mean = new cv.Mat();
  const stdDev = new cv.Mat();
  try {
    cv.meanStdDev(interior, mean, stdDev);
    return stdDev.data64F[0];
  } finally {
    interior.delete();
    warped.delete();
    mean.delete();
    stdDev.delete();
  }
}

/** Pontua um candidato; `null` se não parecer uma carta. */
function verifyCandidate(cv: OpenCv, gray: Mat, edges: Mat, quad: Quad): number | null {
  const support = worstSideEdgeSupport(edges, quad);
  if (support < VERIFY.minSideEdgeSupport) {
    return null;
  }
  const texture = interiorStdDev(cv, gray, quad);
  if (texture < VERIFY.minInteriorStdDev) {
    return null;
  }
  const inner = ringMean(gray, quad, VERIFY.innerRingScale);
  const outer = ringMean(gray, quad, VERIFY.outerRingScale);
  // Carta a encher o recorte (modo uma carta): não há mesa à volta para comparar.
  const contrast =
    outer.coverage >= VERIFY.minOuterRingCoverage
      ? Math.abs(inner.mean - outer.mean)
      : VERIFY.minBorderContrast;
  if (!(contrast >= VERIFY.minBorderContrast)) {
    return null;
  }
  const { width, height } = quadSize(quad);
  const aspectError = Math.abs(width / height / CARD_ASPECT_RATIO - 1);
  return 2 * support + Math.min(contrast, 80) / 80 + Math.min(texture, 70) / 70 - 4 * aspectError;
}

/** Média dos píxeis da borda (≈3 %) e do miolo de uma carta rectificada em ponto pequeno. */
function borderAndCenterMeans(cv: OpenCv, gray: Mat, quad: Quad): { border: number; center: number } {
  const w = 60;
  const h = Math.round(w / CARD_ASPECT_RATIO);
  const warped = warpGray(cv, gray, quad, w, h);
  try {
    const ring = 2;
    let borderSum = 0;
    let borderCount = 0;
    let centerSum = 0;
    let centerCount = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const v = warped.data[y * w + x];
        if (x < ring || y < ring || x >= w - ring || y >= h - ring) {
          borderSum += v;
          borderCount += 1;
        } else if (x > w * 0.2 && x < w * 0.8 && y > h * 0.15 && y < h * 0.85) {
          centerSum += v;
          centerCount += 1;
        }
      }
    }
    return { border: borderSum / borderCount, center: centerSum / centerCount };
  } finally {
    warped.delete();
  }
}

/**
 * A borda preta é mais larga em baixo do que em cima. Uma carta deitada pode
 * ter sido ordenada ao contrário, por isso a orientação decide que margem vai
 * para cada lado; sem orientação clara usa-se a média das duas.
 */
function innerFrameInsetsFor(cv: OpenCv, rgba: Mat, quad: Quad): typeof INNER_FRAME_INSETS {
  const preview = warpCardImage(
    cv,
    rgba,
    quad,
    ORIENTATION_PREVIEW_WIDTH,
    Math.round(ORIENTATION_PREVIEW_WIDTH / CARD_ASPECT_RATIO),
  );
  const orientation = detectCardOrientation(preview);
  const { top, bottom } = INNER_FRAME_INSETS;
  if (orientation === "upright") {
    return INNER_FRAME_INSETS;
  }
  if (orientation === "flipped") {
    return { ...INNER_FRAME_INSETS, top: bottom, bottom: top };
  }
  const middle = (top + bottom) / 2;
  return { ...INNER_FRAME_INSETS, top: middle, bottom: middle };
}

/**
 * Devolve o contorno exterior da carta:
 * - borda escura logo por dentro ⇒ já é o exterior;
 * - senão pode ser a moldura dourada interior: só se expande se a faixa
 *   acrescentada (a borda preta da carta) for claramente mais escura do que a
 *   mesa logo a seguir, ou quase preta. À volta de uma capa ou de uma zona da
 *   carta essa faixa é mesa ou arte e o contorno fica como está.
 */
function resolveOuterEdge(cv: OpenCv, rgba: Mat, gray: Mat, quad: Quad): Quad {
  const { border, center } = borderAndCenterMeans(cv, gray, quad);
  if (border < center * OUTER_BORDER_DARKNESS_RATIO) {
    return quad;
  }
  const expanded = expandInnerFrameToCard(quad, innerFrameInsetsFor(cv, rgba, quad));
  const band = ringMean(gray, expanded, EXPANDED_BORDER_RING_SCALE);
  const outside = ringMean(gray, expanded, VERIFY.outerRingScale);
  if (outside.coverage < VERIFY.minOuterRingCoverage) {
    // Sem mesa à volta (carta a encher o recorte): basta a faixa ser escura.
    return band.mean < center * OUTER_BORDER_DARKNESS_RATIO ? expanded : quad;
  }
  // Cartas encostadas: do lado de fora está a borda preta da vizinha, por isso
  // também conta uma faixa quase preta em relação ao miolo.
  const nearBlack = band.mean <= center * NEAR_BLACK_BORDER_RATIO;
  return nearBlack || band.mean + MIN_EXPANDED_BORDER_CONTRAST <= outside.mean ? expanded : quad;
}

type Line = { point: Point; direction: Point };

/** Recta por mínimos quadrados totais (componente principal dos pontos). */
function fitLine(points: Point[]): Line {
  const mx = points.reduce((s, p) => s + p.x, 0) / points.length;
  const my = points.reduce((s, p) => s + p.y, 0) / points.length;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (const p of points) {
    sxx += (p.x - mx) ** 2;
    sxy += (p.x - mx) * (p.y - my);
    syy += (p.y - my) ** 2;
  }
  const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  return {
    point: { x: mx, y: my },
    direction: { x: Math.cos(angle), y: Math.sin(angle) },
  };
}

function distanceToLine(line: Line, p: Point): number {
  return Math.abs((p.x - line.point.x) * line.direction.y - (p.y - line.point.y) * line.direction.x);
}

/**
 * Recta robusta: ajusta, descarta os pontos longe da recta (texturas da mesa,
 * a moldura interior) e volta a ajustar com os restantes.
 */
function fitLineRobust(points: Point[]): Line | null {
  let inliers = points;
  let line = fitLine(inliers);
  for (let round = 0; round < REFINE_TRIM_ROUNDS; round++) {
    const residuals = inliers.map((p) => distanceToLine(line, p));
    const median = [...residuals].sort((a, b) => a - b)[Math.floor(residuals.length / 2)];
    const limit = Math.max(REFINE_MIN_RESIDUAL_LIMIT, median * REFINE_RESIDUAL_MEDIAN_FACTOR);
    const kept = inliers.filter((_, i) => residuals[i] <= limit);
    if (kept.length < REFINE_MIN_POINTS) {
      return null;
    }
    inliers = kept;
    line = fitLine(inliers);
  }
  return line;
}

/** Ângulo (graus, 0–90) entre duas direções, ignorando o sentido. */
function angleBetween(a: Point, b: Point): number {
  const cos = Math.min(1, Math.abs(a.x * b.x + a.y * b.y) / (Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y)));
  return (Math.acos(cos) * 180) / Math.PI;
}

function intersect(a: Line, b: Line): Point | null {
  const det = a.direction.x * b.direction.y - a.direction.y * b.direction.x;
  if (Math.abs(det) < 1e-6) {
    return null;
  }
  const dx = b.point.x - a.point.x;
  const dy = b.point.y - a.point.y;
  const t = (dx * b.direction.y - dy * b.direction.x) / det;
  return { x: a.point.x + a.direction.x * t, y: a.point.y + a.direction.y * t };
}

/**
 * Pontos de aresta ao longo de um lado: em cada amostra, o máximo do gradiente
 * ao longo da normal. A borda da carta é preta, por isso o contorno exterior é
 * a aresta que fica mais clara para fora; as arestas no sentido contrário (a
 * moldura interior, a arte) são ignoradas.
 */
function sideEdgePoints(
  gx: Mat,
  gy: Mat,
  a: Point,
  b: Point,
  inward: number,
  outwardReach: number,
  neighbours: Quad[],
): Point[] {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  // Cantos ordenados no sentido dos ponteiros do relógio: a normal (−dy, dx) aponta para dentro.
  const outward = { x: (b.y - a.y) / length, y: -(b.x - a.x) / length };
  const found: { p: Point; strength: number }[] = [];
  for (let i = 0; i < REFINE_SAMPLES_PER_SIDE; i++) {
    const t = 0.1 + (0.8 * i) / (REFINE_SAMPLES_PER_SIDE - 1);
    const base = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    let best: { p: Point; strength: number } | null = null;
    for (let d = -inward; d <= outwardReach; d += 0.5) {
      const x = Math.round(base.x + outward.x * d);
      const y = Math.round(base.y + outward.y * d);
      // Cartas encostadas: a procura para fora pára à entrada da carta vizinha.
      if (d > 0 && neighbours.some((quad) => pointInQuad({ x, y }, quad))) {
        break;
      }
      if (x < 1 || y < 1 || x >= gx.cols - 1 || y >= gx.rows - 1) {
        continue;
      }
      const signed = gx.floatPtr(y, x)[0] * outward.x + gy.floatPtr(y, x)[0] * outward.y;
      if (signed > 0 && (!best || signed > best.strength)) {
        best = { p: { x: base.x + outward.x * d, y: base.y + outward.y * d }, strength: signed };
      }
    }
    if (best) {
      found.push(best);
    }
  }
  if (found.length === 0) {
    return [];
  }
  // Descarta amostras sem aresta clara (reflexos, cantos arredondados).
  const median = [...found].sort((x, y) => x.strength - y.strength)[Math.floor(found.length / 2)].strength;
  return found.filter((f) => f.strength >= median * 0.5).map((f) => f.p);
}

/**
 * Afina os 4 lados de cada carta numa cópia maior da foto: cada lado passa a
 * ser a recta que melhor encaixa na aresta mais forte junto dele, e os cantos
 * as interseções. Se a afinação não for fiável, fica o contorno original.
 */
/** Afina um contorno; `null` se o resultado não for fiável (fica o original). */
function refineQuad(gx: Mat, gy: Mat, quad: Quad, neighbours: Quad[]): Quad | null {
  const { width, height } = quadSize(quad);
  const short = Math.min(width, height);
  const inward = Math.max(2, short * REFINE_INWARD_FRACTION);
  const outwardReach = Math.max(2, short * REFINE_OUTWARD_FRACTION);
  const radius = Math.max(inward, outwardReach);
  const lines: Line[] = [];
  for (let side = 0; side < 4; side++) {
    const a = quad[side];
    const b = quad[(side + 1) % 4];
    const points = sideEdgePoints(gx, gy, a, b, inward, outwardReach, neighbours);
    const line = points.length >= REFINE_MIN_POINTS ? fitLineRobust(points) : null;
    const direction = { x: b.x - a.x, y: b.y - a.y };
    const reliable = line !== null && angleBetween(line.direction, direction) <= REFINE_MAX_SIDE_ROTATION_DEG;
    // Lado sem aresta fiável (reflexo, carta encostada): fica onde estava.
    lines.push(reliable ? line : { point: a, direction });
  }
  const corners: Point[] = [];
  for (let i = 0; i < 4; i++) {
    // O canto i é o encontro do lado anterior (i-1 → i) com o lado i (i → i+1).
    const corner = intersect(lines[(i + 3) % 4], lines[i]);
    if (!corner || Math.hypot(corner.x - quad[i].x, corner.y - quad[i].y) > radius * 2) {
      return null;
    }
    corners.push(corner);
  }
  const refined = corners as Quad;
  return isPlausibleCardQuad(refined) ? refined : null;
}

function refineQuads(cv: OpenCv, src: Mat, quads: Quad[], longSide: number): Quad[] {
  if (quads.length === 0) {
    return quads;
  }
  const scale = Math.min(1, longSide / Math.max(src.cols, src.rows));
  const small = new cv.Mat();
  const gray = new cv.Mat();
  const gx = new cv.Mat();
  const gy = new cv.Mat();
  try {
    cv.resize(src, small, new cv.Size(0, 0), scale, scale, cv.INTER_AREA);
    cv.cvtColor(small, gray, cv.COLOR_RGBA2GRAY);
    cv.GaussianBlur(gray, gray, new cv.Size(3, 3), 0);
    cv.Sobel(gray, gx, cv.CV_32F, 1, 0, 3);
    cv.Sobel(gray, gy, cv.CV_32F, 0, 1, 3);
    const scaled = quads.map((quad) => scaleQuad(quad, scale));
    return quads.map((original, index) => {
      const neighbours = scaled.filter((_, other) => other !== index);
      const refined = refineQuad(gx, gy, scaled[index], neighbours);
      return refined ? scaleQuad(refined, 1 / scale) : original;
    });
  } finally {
    small.delete();
    gray.delete();
    gx.delete();
    gy.delete();
  }
}

/** Separa pares de cartas encostadas que passaram como uma carta (≈2× a área típica). */
function splitOversizedPairs(quads: Quad[]): Quad[] {
  if (quads.length < 2) {
    return quads;
  }
  const areas = quads.map(quadArea).sort((a, b) => a - b);
  const median = areas[Math.floor(areas.length / 2)];
  return quads.flatMap((quad) => {
    const ratio = quadArea(quad) / median;
    if (ratio < PAIR_AREA_RATIO.min || ratio > PAIR_AREA_RATIO.max) {
      return [quad];
    }
    const halves = splitQuadGrid(quad, 2, 1).map((half) => orderQuadCorners(half));
    return halves.every((half) => isPlausibleCardQuad(half)) ? halves : [quad];
  });
}

/**
 * Encontra as cartas numa foto e devolve os 4 cantos de cada uma (em píxeis da
 * imagem original), por ordem de leitura.
 *
 * 1. Reduz a foto e procura contornos em 3 canais (cinzento, saturação,
 *    iluminação compensada), com desfoque de mediana contra a textura da mesa.
 * 2. Fica com os quadriláteros com proporção e ângulos de carta.
 * 3. Verifica cada um pelo conteúdo (detalhe, contorno nos 4 lados, borda vs mesa).
 * 4. Entre sobrepostos fica o de melhor pontuação (o maior, se quase empatado).
 * 5. A moldura interior é expandida até ao bordo exterior.
 * 6. Os lados são afinados numa cópia maior da foto.
 */
export function detectCardQuads(
  cv: OpenCv,
  src: Mat,
  options: CardDetectionOptions = TABLE_PHOTO_DETECTION,
): Quad[] {
  const scale = Math.min(1, options.workingLongSide / Math.max(src.cols, src.rows));
  const small = new cv.Mat();
  const gray = new cv.Mat();
  let channels: Mat[] = [];
  let edgeUnion: Mat | null = null;
  try {
    cv.resize(src, small, new cv.Size(0, 0), scale, scale, cv.INTER_AREA);
    cv.cvtColor(small, gray, cv.COLOR_RGBA2GRAY);
    channels = buildChannels(cv, small, gray);
    edgeUnion = cv.Mat.zeros(gray.rows, gray.cols, cv.CV_8UC1);

    const imageArea = small.cols * small.rows;
    const minArea = imageArea * options.minCardAreaFraction;
    const maxArea = imageArea * options.maxCardAreaFraction;
    const candidates = collectCandidates(cv, channels, minArea, maxArea, edgeUnion);

    const scored: ScoredQuad[] = [];
    for (const group of candidates) {
      let best: ScoredQuad | null = null;
      for (const quad of group) {
        const score = verifyCandidate(cv, gray, edgeUnion, quad);
        if (score !== null && (!best || score > best.score)) {
          best = { quad, score };
        }
      }
      if (best) {
        scored.push(best);
      }
    }

    const cards = selectCardQuads(scored, options.maxCards * 2).map((quad) =>
      resolveOuterEdge(cv, small, gray, quad),
    );

    const found = splitOversizedPairs(cards)
      .slice(0, options.maxCards)
      .map((quad) => scaleQuad(quad, 1 / scale));
    return sortQuadsReadingOrder(refineQuads(cv, src, found, options.refineLongSide));
  } finally {
    small.delete();
    gray.delete();
    channels.forEach((channel) => channel.delete());
    edgeUnion?.delete();
  }
}

/** Rectifica uma carta (`src` RGBA) para `width × height` a partir dos seus 4 cantos. */
export function warpCardImage(cv: OpenCv, src: Mat, quad: Quad, width: number, height: number): RgbaImage {
  const srcPts = quadToMat(cv, quad);
  const dstPts = quadToMat(cv, [
    { x: 0, y: 0 },
    { x: width, y: 0 },
    { x: width, y: height },
    { x: 0, y: height },
  ]);
  const m = cv.getPerspectiveTransform(srcPts, dstPts);
  const out = new cv.Mat();
  try {
    cv.warpPerspective(src, out, m, new cv.Size(width, height), cv.INTER_LINEAR, cv.BORDER_REPLICATE);
    return { data: new Uint8ClampedArray(out.data), width, height };
  } finally {
    srcPts.delete();
    dstPts.delete();
    m.delete();
    out.delete();
  }
}
