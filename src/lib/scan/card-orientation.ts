import { NAME_BANNER_REGION } from "@/lib/scan/card-regions";
import { type RgbaPixels, toWhiteness } from "@/lib/scan/image-preprocess";
import type { NormalizedRect } from "@/lib/scan/grid-layout";

/**
 * Uma carta rectificada ao alto pode estar virada 180°. Numa carta normal a
 * caixa de texto (branca) fica em baixo e a arte em cima; em cartas full-art
 * ou foil (caixa de texto escura ou colorida) não há caixa branca e a
 * orientação fica por decidir — nesse caso comparamos as duas hipóteses
 * (0° e 180°) com uma pontuação combinada (caixa de texto + canto do número).
 */
export type CardOrientation = "upright" | "flipped" | "unknown";

/** Faixa (fração da altura) da caixa de texto numa carta ao alto. */
const TEXT_BOX_BAND: [number, number] = [0.66, 0.9];
/**
 * «Branco» é relativo à exposição da foto: um pixel conta como branco se
 * estiver acima desta fração do tom mais claro da própria carta (percentil 98).
 */
const WHITE_FRACTION_OF_BRIGHTEST = 0.75;
const BRIGHTEST_PERCENTILE = 0.98;
/** Carta demasiado escura para ter caixa branca visível. */
const MIN_BRIGHTEST_WHITENESS = 60;
/** Fração mínima de pixels brancos para uma faixa ser a caixa de texto. */
const MIN_TEXT_BOX_WHITE_SHARE = 0.35;
/** A caixa de texto tem de ser pelo menos este múltiplo da faixa oposta. */
const MIN_SHARE_RATIO = 2;
/** Faixa do número de coleção (canto inferior esquerdo), em fração da carta ao alto. */
const COLLECTOR_BAND: [number, number] = [0.88, 0.99];
const COLLECTOR_X_END = 0.42;
/** Margem mínima entre pontuações para escolher 0° vs 180°. */
const SCORE_MARGIN = 4;
/** Faixa do nome tem mais contraste quando a carta está ao alto (foils incluídas). */
const NAME_STD_MIN = 22;
const NAME_STD_MARGIN = 8;
/** Única margem para comparar hipóteses 0° vs 180° na exportação (SSOT). */
export const ORIENTATION_COMPOSITE_MARGIN = 6;
const TEXT_SCORE_WEIGHT = 0.45;

type OrientationSignals = {
  lower: number;
  upper: number;
  uprightCollector: number;
  flippedCollector: number;
  fromText: CardOrientation;
};

function percentile(values: Uint8Array, fraction: number): number {
  const hist = new Uint32Array(256);
  for (const v of values) {
    hist[v]++;
  }
  const target = fraction * values.length;
  let seen = 0;
  for (let v = 0; v < 256; v++) {
    seen += hist[v];
    if (seen >= target) {
      return v;
    }
  }
  return 255;
}

/** Fração de pixels «brancos» numa faixa horizontal (fração da altura). */
function bandWhiteShare(white: Uint8Array, width: number, height: number, band: [number, number], threshold: number): number {
  const from = Math.round(band[0] * height) * width;
  const to = Math.round(band[1] * height) * width;
  let count = 0;
  for (let i = from; i < to; i++) {
    if (white[i] >= threshold) {
      count++;
    }
  }
  return count / Math.max(1, to - from);
}

function collectorBandWhiteShare(
  white: Uint8Array,
  width: number,
  height: number,
  threshold: number,
  /** Se true, mede a zona que seria o canto inferior esquerdo numa carta rodada 180°. */
  asFlipped: boolean,
): number {
  const yBand = asFlipped
    ? ([1 - COLLECTOR_BAND[1], 1 - COLLECTOR_BAND[0]] as [number, number])
    : COLLECTOR_BAND;
  const fromY = Math.round(yBand[0] * height);
  const toY = Math.round(yBand[1] * height);
  const xEnd = Math.round(COLLECTOR_X_END * width);
  const xStart = asFlipped ? width - xEnd : 0;
  const xStop = asFlipped ? width : xEnd;
  let count = 0;
  let total = 0;
  for (let y = fromY; y < toY; y++) {
    for (let x = xStart; x < xStop; x++) {
      total += 1;
      if (white[y * width + x] >= threshold) {
        count += 1;
      }
    }
  }
  return count / Math.max(1, total);
}

function orientationFromTextBox(lower: number, upper: number): CardOrientation {
  if (lower >= MIN_TEXT_BOX_WHITE_SHARE && lower >= upper * MIN_SHARE_RATIO) {
    return "upright";
  }
  if (upper >= MIN_TEXT_BOX_WHITE_SHARE && upper >= lower * MIN_SHARE_RATIO) {
    return "flipped";
  }
  return "unknown";
}

function measureOrientationSignals(pixels: RgbaPixels): OrientationSignals | null {
  const white = toWhiteness(pixels);
  const { width, height } = pixels;
  const brightest = percentile(white, BRIGHTEST_PERCENTILE);
  if (brightest < MIN_BRIGHTEST_WHITENESS) {
    return null;
  }
  const threshold = brightest * WHITE_FRACTION_OF_BRIGHTEST;
  const lower = bandWhiteShare(white, width, height, TEXT_BOX_BAND, threshold);
  const upper = bandWhiteShare(white, width, height, [1 - TEXT_BOX_BAND[1], 1 - TEXT_BOX_BAND[0]], threshold);
  const uprightCollector = collectorBandWhiteShare(white, width, height, threshold, false);
  const flippedCollector = collectorBandWhiteShare(white, width, height, threshold, true);
  return {
    lower,
    upper,
    uprightCollector,
    flippedCollector,
    fromText: orientationFromTextBox(lower, upper),
  };
}

/**
 * Quanto maior, mais provável que a imagem já esteja ao alto (caixa em baixo,
 * número no canto inferior esquerdo).
 */
function uprightnessScore(signals: OrientationSignals): number {
  let score = 0;
  const { lower, upper, uprightCollector, flippedCollector } = signals;
  if (lower >= MIN_TEXT_BOX_WHITE_SHARE && lower >= upper * MIN_SHARE_RATIO) {
    score += 90;
  } else if (upper >= MIN_TEXT_BOX_WHITE_SHARE && upper >= lower * MIN_SHARE_RATIO) {
    score -= 90;
  } else {
    score += (lower - upper) * 45;
  }
  score += (uprightCollector - flippedCollector) * 55;
  return score;
}

function regionWhitenessStdDev(pixels: RgbaPixels, region: NormalizedRect): number {
  const white = toWhiteness(pixels);
  const { width, height } = pixels;
  const x0 = Math.max(0, Math.floor(region.x * width));
  const y0 = Math.max(0, Math.floor(region.y * height));
  const x1 = Math.min(width, Math.ceil((region.x + region.width) * width));
  const y1 = Math.min(height, Math.ceil((region.y + region.height) * height));
  if (x1 <= x0 || y1 <= y0) {
    return 0;
  }
  let sum = 0;
  let sumSq = 0;
  let count = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const v = white[y * width + x]!;
      sum += v;
      sumSq += v * v;
      count += 1;
    }
  }
  if (count === 0) {
    return 0;
  }
  const mean = sum / count;
  return Math.sqrt(Math.max(0, sumSq / count - mean * mean));
}

/** Contraste na faixa do nome — indicador fiável em foils sem caixa branca. */
export function nameBannerStdDev(pixels: RgbaPixels): number {
  return regionWhitenessStdDev(pixels, NAME_BANNER_REGION);
}

/**
 * Pontuação combinada para uma hipótese de orientação (maior = mais provável ao alto).
 * Usada só em `uprightCardPixels` — não pré-rotações separadas no pipeline.
 */
export function compositeUprightScore(pixels: RgbaPixels): number {
  const signals = measureOrientationSignals(pixels);
  const name = nameBannerStdDev(pixels);
  const text = signals ? uprightnessScore(signals) : 0;
  return name + text * TEXT_SCORE_WEIGHT;
}

export type OrientationDecisionTrace = {
  scoreAsIs: number;
  scoreRotated: number;
  chosen: "as_is" | "rotated";
  reason: "composite" | "name_tie" | "detect";
};

/** Diagnóstico (testes / scripts) — espelha `uprightCardPixels` sem copiar pixels. */
export function traceOrientationDecision(pixels: RgbaPixels): OrientationDecisionTrace {
  const rotated = rotateRgba180(pixels);
  const scoreAsIs = compositeUprightScore(pixels);
  const scoreRotated = compositeUprightScore(rotated);
  if (scoreRotated >= scoreAsIs + ORIENTATION_COMPOSITE_MARGIN) {
    return { scoreAsIs, scoreRotated, chosen: "rotated", reason: "composite" };
  }
  if (scoreAsIs >= scoreRotated + ORIENTATION_COMPOSITE_MARGIN) {
    return { scoreAsIs, scoreRotated, chosen: "as_is", reason: "composite" };
  }
  const detect = detectCardOrientation(pixels);
  if (detect === "flipped") {
    return { scoreAsIs, scoreRotated, chosen: "rotated", reason: "detect" };
  }
  if (detect === "upright" && !nameBannerFavorsRotate(pixels, rotated)) {
    return { scoreAsIs, scoreRotated, chosen: "as_is", reason: "detect" };
  }
  if (nameBannerFavorsRotate(pixels, rotated)) {
    return { scoreAsIs, scoreRotated, chosen: "rotated", reason: "name_tie" };
  }
  if (nameBannerFavorsUpright(pixels, rotated)) {
    return { scoreAsIs, scoreRotated, chosen: "as_is", reason: "name_tie" };
  }
  return { scoreAsIs, scoreRotated, chosen: "as_is", reason: "detect" };
}

function collectorFavorsFlip(signals: OrientationSignals): boolean {
  const { uprightCollector, flippedCollector } = signals;
  return flippedCollector > uprightCollector * 1.35 && flippedCollector - uprightCollector >= 0.2;
}

export function detectCardOrientation(pixels: RgbaPixels): CardOrientation {
  const signals = measureOrientationSignals(pixels);
  if (!signals) {
    return "unknown";
  }

  if (signals.fromText === "flipped") {
    return "flipped";
  }

  if (signals.fromText === "upright") {
    const weakLowerDominance = signals.lower < signals.upper * (MIN_SHARE_RATIO + 0.75);
    if (weakLowerDominance && collectorFavorsFlip(signals)) {
      return "flipped";
    }
    return "upright";
  }

  const { uprightCollector, flippedCollector } = signals;
  const collectorContrast = Math.abs(uprightCollector - flippedCollector);
  const strongCollector =
    Math.max(uprightCollector, flippedCollector) >= 0.28 && collectorContrast >= 0.18;

  if (!strongCollector) {
    return "unknown";
  }

  const rotated = measureOrientationSignals(rotateRgba180(pixels));
  if (!rotated) {
    return "unknown";
  }
  const asIs = uprightnessScore(signals);
  const turned = uprightnessScore(rotated);
  if (asIs >= turned + SCORE_MARGIN) {
    return "upright";
  }
  if (turned >= asIs + SCORE_MARGIN) {
    return "flipped";
  }
  return "unknown";
}

function nameBannerFavorsRotate(image: RgbaPixels, rotated: RgbaPixels): boolean {
  const nameAsIs = nameBannerStdDev(image);
  const nameRot = nameBannerStdDev(rotated);
  return nameRot >= nameAsIs + NAME_STD_MARGIN && nameRot >= NAME_STD_MIN;
}

function nameBannerFavorsUpright(image: RgbaPixels, rotated: RgbaPixels): boolean {
  const nameAsIs = nameBannerStdDev(image);
  const nameRot = nameBannerStdDev(rotated);
  return nameAsIs >= nameRot + NAME_STD_MARGIN && nameAsIs >= NAME_STD_MIN;
}

/** Escolhe 0° vs 180° para exportar JPEGs (SSOT: compara sempre as duas hipóteses). */
export function uprightCardPixels<T extends RgbaPixels>(image: T): T {
  const rotated = rotateRgba180(image);
  const trace = traceOrientationDecision(image);
  return trace.chosen === "rotated" ? rotated : image;
}

/** Roda uma imagem RGBA 180° (nova cópia). */
export function rotateRgba180<T extends RgbaPixels>(image: T): T {
  const { data, width, height } = image;
  const out = new Uint8ClampedArray(data.length);
  const pixels = width * height;
  for (let p = 0; p < pixels; p++) {
    const from = p * 4;
    const to = (pixels - 1 - p) * 4;
    out[to] = data[from];
    out[to + 1] = data[from + 1];
    out[to + 2] = data[from + 2];
    out[to + 3] = data[from + 3];
  }
  return { ...image, data: out };
}