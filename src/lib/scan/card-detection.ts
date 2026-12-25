import type { Mat } from "@techstark/opencv-js";
import {
  expandInnerFrameToCard,
  isPlausibleCardQuad,
  orderQuadCorners,
  type Point,
  type Quad,
  quadArea,
  rotatedRectCorners,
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
};

export const TABLE_PHOTO_DETECTION: CardDetectionOptions = {
  maxCards: 6,
  minCardAreaFraction: 0.012,
  maxCardAreaFraction: 0.4,
  workingLongSide: 1000,
};

export const SINGLE_CARD_DETECTION: CardDetectionOptions = {
  maxCards: 3,
  minCardAreaFraction: 0.12,
  maxCardAreaFraction: 0.98,
  workingLongSide: 640,
};

/** Borda mais escura que o miolo ⇒ contorno exterior; senão é a moldura interior. */
const OUTER_BORDER_DARKNESS_RATIO = 0.62;
const APPROX_EPSILON_RATIO = 0.02;
const MIN_HULL_FILL_FOR_RECT = 0.86;
/** Um contorno com ≈2× a área mediana das cartas é um par de cartas encostadas. */
const PAIR_AREA_RATIO = { min: 1.65, max: 2.5 };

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

function collectCandidates(
  cv: OpenCv,
  edges: Mat,
  minArea: number,
  maxArea: number,
  singles: Quad[],
  blobs: Quad[],
): void {
  const contours = new cv.MatVector();
  const hierarchy = new cv.Mat();
  try {
    cv.findContours(edges, contours, hierarchy, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);
    for (let i = 0; i < contours.size(); i++) {
      const contour = contours.get(i);
      try {
        const area = cv.contourArea(contour);
        if (area < minArea * 0.6) {
          continue;
        }
        const quad = contourToQuad(cv, contour);
        if (!quad) {
          continue;
        }
        const qa = quadArea(quad);
        if (qa >= minArea && qa <= maxArea && isPlausibleCardQuad(quad)) {
          singles.push(quad);
        } else if (qa > minArea * 2 && qa <= maxArea * 6) {
          const cells = splitBlobIntoCards(quad);
          if (cells && cells.every((c) => quadArea(c) >= minArea && quadArea(c) <= maxArea)) {
            blobs.push(...cells);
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

function quadToMat(cv: OpenCv, quad: Quad): Mat {
  return cv.matFromArray(4, 1, cv.CV_32FC2, quad.flatMap((p) => [p.x, p.y]));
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
 */
export function detectCardQuads(
  cv: OpenCv,
  src: Mat,
  options: CardDetectionOptions = TABLE_PHOTO_DETECTION,
): Quad[] {
  const scale = Math.min(1, options.workingLongSide / Math.max(src.cols, src.rows));
  const small = new cv.Mat();
  const gray = new cv.Mat();
  const equalized = new cv.Mat();
  const blurred = new cv.Mat();
  const binary = new cv.Mat();
  const edges = new cv.Mat();
  const closeKernel = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(5, 5));
  const dilateKernel = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, 3));
  const clahe = new cv.CLAHE(2.5, new cv.Size(8, 8));
  try {
    cv.resize(src, small, new cv.Size(0, 0), scale, scale, cv.INTER_AREA);
    cv.cvtColor(small, gray, cv.COLOR_RGBA2GRAY);
    // CLAHE realça contraste local: numa mesa escura a borda preta da carta
    // fica distinguível do tampo.
    clahe.apply(gray, equalized);
    cv.GaussianBlur(equalized, blurred, new cv.Size(5, 5), 0);

    const imageArea = small.cols * small.rows;
    const minArea = imageArea * options.minCardAreaFraction;
    const maxArea = imageArea * options.maxCardAreaFraction;
    const otsu = cv.threshold(blurred, binary, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU);
    const thresholdPairs: [number, number][] = [
      [Math.max(10, otsu * 0.4), Math.max(30, otsu * 0.9)],
      [25, 75],
    ];

    const singles: Quad[] = [];
    const blobs: Quad[] = [];
    for (const [low, high] of thresholdPairs) {
      cv.Canny(blurred, edges, low, high);
      cv.morphologyEx(edges, edges, cv.MORPH_CLOSE, closeKernel);
      cv.dilate(edges, edges, dilateKernel);
      collectCandidates(cv, edges, minArea, maxArea, singles, blobs);
    }

    const selected = selectCardQuads([...singles, ...blobs], options.maxCards * 2);
    const cards = selected.map((quad) => {
      const { border, center } = borderAndCenterMeans(cv, gray, quad);
      return border < center * OUTER_BORDER_DARKNESS_RATIO ? quad : expandInnerFrameToCard(quad);
    });

    return sortQuadsReadingOrder(
      splitOversizedPairs(cards)
        .slice(0, options.maxCards)
        .map((quad) => scaleQuad(quad, 1 / scale)),
    );
  } finally {
    small.delete();
    gray.delete();
    equalized.delete();
    blurred.delete();
    binary.delete();
    edges.delete();
    closeKernel.delete();
    dilateKernel.delete();
    clahe.delete();
  }
}

/** Rectifica uma carta (`src` RGBA) para `width × height` a partir dos seus 4 cantos. */
export function warpCardImage(
  cv: OpenCv,
  src: Mat,
  quad: Quad,
  width: number,
  height: number,
): RgbaImage {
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
