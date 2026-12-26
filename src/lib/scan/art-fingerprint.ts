import { rotateRgba180 } from "@/lib/scan/card-orientation";
import type { RgbaPixels } from "@/lib/scan/image-preprocess";

/**
 * «Impressão digital» visual da arte de uma carta, para a reconhecer pela
 * imagem comparando-a com as imagens oficiais do catálogo.
 *
 * Combina duas assinaturas da janela da arte:
 * - **hash perceptual (pHash)**: a arte reduzida a 32×32 tons de cinzento,
 *   resumida pelas 63 frequências baixas da DCT (cada bit diz se a frequência
 *   está acima da mediana). Resiste a desfoque, compressão, brilho e pequenos
 *   desvios do recorte;
 * - **cor**: a cromaticidade média (r, g) numa grelha 6×4, que separa artes
 *   com formas parecidas mas cores diferentes.
 *
 * O mesmo código corre no telemóvel (carta fotografada) e no servidor (imagens
 * do catálogo, no sync diário), sem DOM nem dependências, para que as duas
 * assinaturas sejam comparáveis.
 */

/** Janela da arte numa carta de moldura normal (frações da carta endireitada). */
export const ART_WINDOW = { x: 0.07, y: 0.06, width: 0.86, height: 0.44 };

/** Versão do algoritmo, guardada com cada assinatura: mudar o algoritmo invalida as antigas. */
export const ART_FINGERPRINT_VERSION = "v1";

const HASH_SIZE = 32;
const DCT_SIZE = 8;
const HASH_BITS = DCT_SIZE * DCT_SIZE - 1;
const COLOUR_COLUMNS = 6;
const COLOUR_ROWS = 4;
const COLOUR_VALUES = COLOUR_COLUMNS * COLOUR_ROWS * 2;
/** Peso da diferença de cor (soma das diferenças de cromaticidade) face aos bits do hash. */
const COLOUR_WEIGHT = 2;

export type ArtFingerprint = {
  /** 63 bits do pHash, em dois inteiros de 32 bits (bit 63 sempre a 0). */
  hash: Uint32Array;
  /** Cromaticidades (r, g) por célula da grelha de cor, 0–1. */
  colour: Float32Array;
};

export type Region = { x: number; y: number; width: number; height: number };

/**
 * Reduz uma região da imagem a `columns`×`rows` células pela média exacta das
 * áreas (cada píxel conta pela fração que cai na célula). Devolve RGB por célula.
 */
function areaAverage(pixels: RgbaPixels, region: Region, columns: number, rows: number): Float64Array {
  const { data, width, height } = pixels;
  const out = new Float64Array(columns * rows * 3);
  const x0 = region.x * width;
  const y0 = region.y * height;
  const cellW = (region.width * width) / columns;
  const cellH = (region.height * height) / rows;
  for (let row = 0; row < rows; row++) {
    const top = y0 + row * cellH;
    const bottom = top + cellH;
    for (let column = 0; column < columns; column++) {
      const left = x0 + column * cellW;
      const right = left + cellW;
      let r = 0;
      let g = 0;
      let b = 0;
      let weight = 0;
      for (let y = Math.max(0, Math.floor(top)); y < Math.min(height, Math.ceil(bottom)); y++) {
        const wy = Math.min(bottom, y + 1) - Math.max(top, y);
        for (let x = Math.max(0, Math.floor(left)); x < Math.min(width, Math.ceil(right)); x++) {
          const w = wy * (Math.min(right, x + 1) - Math.max(left, x));
          const i = (y * width + x) * 4;
          r += data[i] * w;
          g += data[i + 1] * w;
          b += data[i + 2] * w;
          weight += w;
        }
      }
      const o = (row * columns + column) * 3;
      const norm = weight > 0 ? 1 / weight : 0;
      out[o] = r * norm;
      out[o + 1] = g * norm;
      out[o + 2] = b * norm;
    }
  }
  return out;
}

const COSINES: Float64Array[] = Array.from({ length: DCT_SIZE }, (_, u) =>
  Float64Array.from({ length: HASH_SIZE }, (_, x) => Math.cos(((2 * x + 1) * u * Math.PI) / (2 * HASH_SIZE))),
);

function perceptualHash(pixels: RgbaPixels, window: Region): Uint32Array {
  const cells = areaAverage(pixels, window, HASH_SIZE, HASH_SIZE);
  const gray = new Float64Array(HASH_SIZE * HASH_SIZE);
  for (let p = 0; p < gray.length; p++) {
    gray[p] = 0.299 * cells[p * 3] + 0.587 * cells[p * 3 + 1] + 0.114 * cells[p * 3 + 2];
  }
  const coefficients: number[] = [];
  for (let u = 0; u < DCT_SIZE; u++) {
    for (let v = 0; v < DCT_SIZE; v++) {
      if (u === 0 && v === 0) {
        continue;
      }
      let sum = 0;
      for (let y = 0; y < HASH_SIZE; y++) {
        const cy = COSINES[v][y];
        for (let x = 0; x < HASH_SIZE; x++) {
          sum += gray[y * HASH_SIZE + x] * COSINES[u][x] * cy;
        }
      }
      coefficients.push(sum);
    }
  }
  const median = [...coefficients].sort((a, b) => a - b)[Math.floor(HASH_BITS / 2)];
  const hash = new Uint32Array(2);
  coefficients.forEach((value, bit) => {
    if (value > median) {
      hash[bit >> 5] |= 1 << (bit & 31);
    }
  });
  return hash;
}

function colourSignature(pixels: RgbaPixels, window: Region): Float32Array {
  const cells = areaAverage(pixels, window, COLOUR_COLUMNS, COLOUR_ROWS);
  const colour = new Float32Array(COLOUR_VALUES);
  for (let c = 0; c < COLOUR_COLUMNS * COLOUR_ROWS; c++) {
    const r = cells[c * 3];
    const g = cells[c * 3 + 1];
    const b = cells[c * 3 + 2];
    const sum = r + g + b + 1;
    colour[c * 2] = r / sum;
    colour[c * 2 + 1] = g / sum;
  }
  return colour;
}

/** Assinatura de uma carta já endireitada (formato da carta, ao alto). */
export function computeArtFingerprint(card: RgbaPixels, window: Region = ART_WINDOW): ArtFingerprint {
  return { hash: perceptualHash(card, window), colour: colourSignature(card, window) };
}

/**
 * Deslocamentos e escalas da janela da arte usados na carta fotografada: o
 * contorno detetado pode estar alguns % ao lado do bordo real (sobretudo em
 * mesas escuras), e a comparação fica com a melhor das variantes.
 */
const QUERY_SHIFT = 0.03;
const QUERY_SCALES = [0.94, 1, 1.06];

/** Janelas da arte a experimentar numa carta fotografada. */
export function artQueryWindows(): Region[] {
  const windows: Region[] = [];
  for (const scale of QUERY_SCALES) {
    const width = ART_WINDOW.width * scale;
    const height = ART_WINDOW.height * scale;
    const x = ART_WINDOW.x + (ART_WINDOW.width - width) / 2;
    const y = ART_WINDOW.y + (ART_WINDOW.height - height) / 2;
    for (const dy of [-QUERY_SHIFT, 0, QUERY_SHIFT]) {
      for (const dx of [-QUERY_SHIFT, 0, QUERY_SHIFT]) {
        windows.push({ x: x + dx, y: y + dy, width, height });
      }
    }
  }
  return windows;
}

/**
 * Assinaturas de uma carta fotografada: todas as janelas, na carta tal como
 * está e rodada 180° (uma foil virada não se distingue pela caixa de texto).
 */
export function computeArtQueryFingerprints(card: RgbaPixels): ArtFingerprint[] {
  const rotated = rotateRgba180(card);
  const windows = artQueryWindows();
  return [card, rotated].flatMap((image) => windows.map((window) => computeArtFingerprint(image, window)));
}

/** Menor distância entre as assinaturas da foto e a de uma carta do catálogo. */
export function bestArtDistance(queries: ArtFingerprint[], reference: ArtFingerprint): number {
  let best = Infinity;
  for (const query of queries) {
    best = Math.min(best, artFingerprintDistance(query, reference));
  }
  return best;
}

function popcount(value: number): number {
  let v = value - ((value >>> 1) & 0x55555555);
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

/**
 * Distância entre duas assinaturas: bits diferentes do hash (0–63) mais a
 * diferença de cor pesada. A mesma arte fica tipicamente abaixo de ~16;
 * artes diferentes acima de ~18.
 */
export function artFingerprintDistance(a: ArtFingerprint, b: ArtFingerprint): number {
  const bits = popcount(a.hash[0] ^ b.hash[0]) + popcount(a.hash[1] ^ b.hash[1]);
  let colour = 0;
  for (let i = 0; i < COLOUR_VALUES; i++) {
    colour += Math.abs(a.colour[i] - b.colour[i]);
  }
  return bits + COLOUR_WEIGHT * colour;
}

function hex(value: number, digits: number): string {
  return value.toString(16).padStart(digits, "0");
}

/** Texto compacto para guardar na base de dados ou enviar ao servidor («v1.<hash>.<cor>»). */
export function serializeArtFingerprint({ hash, colour }: ArtFingerprint): string {
  const colourHex = Array.from(colour, (value) => hex(Math.round(Math.min(1, Math.max(0, value)) * 255), 2)).join("");
  return `${ART_FINGERPRINT_VERSION}.${hex(hash[1], 8)}${hex(hash[0], 8)}.${colourHex}`;
}

const SERIALIZED_PATTERN = new RegExp(`^${ART_FINGERPRINT_VERSION}\\.([0-9a-f]{16})\\.([0-9a-f]{${COLOUR_VALUES * 2}})$`);

/** Lê uma assinatura guardada; `null` se for de outra versão ou estiver mal formada. */
export function parseArtFingerprint(text: string | null | undefined): ArtFingerprint | null {
  const match = text ? SERIALIZED_PATTERN.exec(text) : null;
  if (!match) {
    return null;
  }
  const hash = new Uint32Array([parseInt(match[1].slice(8), 16), parseInt(match[1].slice(0, 8), 16)]);
  const colour = new Float32Array(COLOUR_VALUES);
  for (let i = 0; i < COLOUR_VALUES; i++) {
    colour[i] = parseInt(match[2].slice(i * 2, i * 2 + 2), 16) / 255;
  }
  return { hash, colour };
}
