import type { PSM, Worker } from "tesseract.js";
import { COLLECTOR_NUMBER_REGIONS, NAME_BANNER_REGION } from "@/lib/scan/card-regions";
import type { ScanOcrReading } from "@/lib/scan/card-match";
import { parseCollectorNumber } from "@/lib/scan/collector-number";
import { countLetters } from "@/lib/scan/fuzzy-name";
import { CARD_ASPECT_RATIO, type NormalizedRect } from "@/lib/scan/grid-layout";
import {
  binarizeForText,
  EMPTY_CELL_EDGE_DENSITY,
  edgeDensity,
  grayToRgba,
  type RgbaPixels,
  toGrayscale,
  toWhiteness,
} from "@/lib/scan/image-preprocess";
import { mapRectForStillImage } from "@/lib/scan/preview-mapping";

/** Altura alvo (px) de cada zona depois de ampliar, para o texto ficar ~30–60 px. */
const NAME_REGION_TARGET_HEIGHT = 180;
const NUMBER_REGION_TARGET_HEIGHT = 110;
const MAX_UPSCALE = 5;
/** Margem branca à volta do texto — o Tesseract lê pior junto às bordas. */
const OCR_PADDING = 16;
const EMPTY_CHECK_WIDTH = 100;

const NAME_WHITELIST =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz',-.! ";
const NUMBER_WHITELIST = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/ab*. ";

let workerPromise: Promise<Worker> | null = null;

async function getOcrWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker, OEM } = await import("tesseract.js");
      return createWorker("eng", OEM.LSTM_ONLY, { logger: () => {} });
    })().catch((err: unknown) => {
      workerPromise = null;
      throw err;
    });
  }
  return workerPromise;
}

export async function terminateOcrWorker(): Promise<void> {
  if (workerPromise) {
    const worker = await workerPromise;
    workerPromise = null;
    await worker.terminate();
  }
}

function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Não foi possível carregar a imagem."));
    };
    img.src = url;
  });
}

function create2d(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    throw new Error("Canvas indisponível.");
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  return { canvas, ctx };
}

/**
 * Canal usado para separar texto do fundo: primeiro a «brancura» (texto branco
 * sobre faixas coloridas), depois a luminância como alternativa.
 */
const CHANNELS: ((pixels: RgbaPixels) => Uint8Array)[] = [toWhiteness, toGrayscale];

/**
 * Recorta a zona da carta, amplia, binariza e devolve um canvas pronto para OCR
 * (texto preto sobre branco com margem).
 */
function prepareRegion(
  card: HTMLCanvasElement,
  region: NormalizedRect,
  targetHeight: number,
  channel: (pixels: RgbaPixels) => Uint8Array,
): HTMLCanvasElement {
  const sx = region.x * card.width;
  const sy = region.y * card.height;
  const sw = region.width * card.width;
  const sh = region.height * card.height;
  const scale = Math.min(MAX_UPSCALE, Math.max(1, targetHeight / sh));
  const w = Math.round(sw * scale);
  const h = Math.round(sh * scale);

  const { ctx: scaledCtx } = create2d(w, h);
  scaledCtx.drawImage(card, sx, sy, sw, sh, 0, 0, w, h);
  const pixels = scaledCtx.getImageData(0, 0, w, h);
  const binary = binarizeForText(channel(pixels));

  const { canvas: out, ctx } = create2d(w + OCR_PADDING * 2, h + OCR_PADDING * 2);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.putImageData(new ImageData(grayToRgba(binary), w, h), OCR_PADDING, OCR_PADDING);
  return out;
}

function looksEmpty(card: HTMLCanvasElement): boolean {
  const w = EMPTY_CHECK_WIDTH;
  const h = Math.round((card.height / card.width) * w);
  const { ctx } = create2d(w, h);
  ctx.drawImage(card, 0, 0, w, h);
  const gray = toGrayscale(ctx.getImageData(0, 0, w, h));
  return edgeDensity(gray, w, h) < EMPTY_CELL_EDGE_DENSITY;
}

/** Desenha a imagem num canvas com a proporção de uma carta (recorte central). */
function toCardCanvas(img: HTMLImageElement): HTMLCanvasElement {
  const { sx, sy, sw, sh } = mapRectForStillImage(
    { x: 0, y: 0, width: 1, height: 1 },
    { width: img.naturalWidth, height: img.naturalHeight },
    CARD_ASPECT_RATIO,
  );
  const { canvas, ctx } = create2d(sw, sh);
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
  return canvas;
}

async function recognizeLine(
  worker: Worker,
  image: HTMLCanvasElement,
  params: { psm: PSM; whitelist: string },
): Promise<string> {
  await worker.setParameters({
    tessedit_pageseg_mode: params.psm,
    tessedit_char_whitelist: params.whitelist,
    preserve_interword_spaces: "1",
  });
  const { data } = await worker.recognize(image);
  return (data.text ?? "").replace(/\s+/g, " ").trim();
}

/**
 * Lê uma carta já recortada (Mesa / câmara) ou uma foto de uma carta
 * (ficheiros): OCR separado da faixa do nome e do número de coleção.
 */
export async function readCardFromFile(file: Blob): Promise<ScanOcrReading> {
  const [tesseract, worker, img] = await Promise.all([
    import("tesseract.js"),
    getOcrWorker(),
    loadImage(file),
  ]);
  const card = toCardCanvas(img);
  const empty = looksEmpty(card);
  // Célula aparentemente vazia: uma só leitura rápida do número para confirmar,
  // em vez de todas as tentativas (o OCR é a parte lenta no telemóvel).
  const numberRegions = empty ? COLLECTOR_NUMBER_REGIONS.slice(0, 1) : COLLECTOR_NUMBER_REGIONS;
  const numberChannels = empty ? CHANNELS.slice(0, 1) : CHANNELS;

  const numberTexts: string[] = [];
  numberSearch: for (const region of numberRegions) {
    for (const channel of numberChannels) {
      const text = await recognizeLine(
        worker,
        prepareRegion(card, region, NUMBER_REGION_TARGET_HEIGHT, channel),
        { psm: tesseract.PSM.SINGLE_LINE, whitelist: NUMBER_WHITELIST },
      );
      if (text) {
        numberTexts.push(text.slice(0, 80));
      }
      if (parseCollectorNumber(text)) {
        break numberSearch;
      }
    }
  }

  const numberFound = numberTexts.some((t) => parseCollectorNumber(t));
  if (empty && !numberFound) {
    return { nameTexts: [], numberTexts, looksEmpty: true };
  }

  // O nome só é decisivo no servidor (contra o catálogo), por isso envia todas
  // as leituras com texto suficiente.
  const nameTexts: string[] = [];
  for (const channel of CHANNELS) {
    const text = await recognizeLine(
      worker,
      prepareRegion(card, NAME_BANNER_REGION, NAME_REGION_TARGET_HEIGHT, channel),
      { psm: tesseract.PSM.SINGLE_BLOCK, whitelist: NAME_WHITELIST },
    );
    if (countLetters(text) >= 2) {
      nameTexts.push(text.slice(0, 200));
    }
  }

  return { nameTexts, numberTexts, looksEmpty: empty };
}
