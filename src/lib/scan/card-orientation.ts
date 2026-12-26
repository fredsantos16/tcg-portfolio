import { type RgbaPixels, toWhiteness } from "@/lib/scan/image-preprocess";

/**
 * Uma carta rectificada ao alto pode estar virada 180°. Numa carta normal a
 * caixa de texto (branca) fica em baixo e a arte em cima; em cartas full-art
 * ou foil (caixa de texto escura ou colorida) não há caixa branca e a
 * orientação fica por decidir — nesse caso não se roda nada.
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

export function detectCardOrientation(pixels: RgbaPixels): CardOrientation {
  const white = toWhiteness(pixels);
  const { width, height } = pixels;
  const brightest = percentile(white, BRIGHTEST_PERCENTILE);
  if (brightest < MIN_BRIGHTEST_WHITENESS) {
    return "unknown";
  }
  const threshold = brightest * WHITE_FRACTION_OF_BRIGHTEST;
  const lower = bandWhiteShare(white, width, height, TEXT_BOX_BAND, threshold);
  const upper = bandWhiteShare(white, width, height, [1 - TEXT_BOX_BAND[1], 1 - TEXT_BOX_BAND[0]], threshold);
  if (lower >= MIN_TEXT_BOX_WHITE_SHARE && lower >= upper * MIN_SHARE_RATIO) {
    return "upright";
  }
  if (upper >= MIN_TEXT_BOX_WHITE_SHARE && upper >= lower * MIN_SHARE_RATIO) {
    return "flipped";
  }
  return "unknown";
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
