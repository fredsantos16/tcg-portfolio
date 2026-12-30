import type { PSM, Worker } from "tesseract.js";
import { detectCardOrientation } from "@/lib/scan/card-orientation";
import {
  chooseOrientationByRulesText,
  RULES_TEXT_REGION,
} from "@/lib/scan/rules-orientation";
import {
  BATTLEFIELD_NAME_REGION,
  BATTLEFIELD_NUMBER_REGIONS,
  BATTLEFIELD_RULES_REGION,
  COLLECTOR_NUMBER_REGIONS,
  NAME_BANNER_REGION,
} from "@/lib/scan/card-regions";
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
const RULES_REGION_TARGET_HEIGHT = 200;
const NUMBER_REGION_TARGET_HEIGHT = 110;
const MAX_UPSCALE = 5;
/** Margem branca à volta do texto — o Tesseract lê pior junto às bordas. */
const OCR_PADDING = 16;
const EMPTY_CHECK_WIDTH = 100;
/** Limites do pedido à API (`/api/scan/session`). */
const MAX_NAME_TEXTS = 4;
const MAX_NUMBER_TEXTS = 6;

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

type Orientation = "upright" | "flipped";

function rotate180(card: HTMLCanvasElement): HTMLCanvasElement {
  const { canvas, ctx } = create2d(card.width, card.height);
  ctx.translate(card.width, card.height);
  ctx.rotate(Math.PI);
  ctx.drawImage(card, 0, 0);
  return canvas;
}

/** Roda 90°: `clockwise` = sentido dos ponteiros do relógio (battlefields). */
function rotate90(card: HTMLCanvasElement, clockwise: boolean): HTMLCanvasElement {
  const { canvas, ctx } = create2d(card.height, card.width);
  if (clockwise) {
    ctx.translate(canvas.width, 0);
    ctx.rotate(Math.PI / 2);
  } else {
    ctx.translate(0, canvas.height);
    ctx.rotate(-Math.PI / 2);
  }
  ctx.drawImage(card, 0, 0);
  return canvas;
}

/**
 * A carta rectificada já vem ao alto quando a extração o consegue decidir; se
 * não (full-art, foil, recorte simples), tenta as duas orientações.
 */
function likelyOrientations(card: HTMLCanvasElement): Orientation[] {
  const w = EMPTY_CHECK_WIDTH;
  const h = Math.round((card.height / card.width) * w);
  const { ctx } = create2d(w, h);
  ctx.drawImage(card, 0, 0, w, h);
  const orientation = detectCardOrientation(ctx.getImageData(0, 0, w, h));
  return orientation === "unknown" ? ["upright", "flipped"] : [orientation];
}

async function readCollectorNumber(
  worker: Worker,
  card: HTMLCanvasElement,
  psm: PSM,
  quick: boolean,
  regions: readonly { x: number; y: number; width: number; height: number }[] = COLLECTOR_NUMBER_REGIONS,
): Promise<{ texts: string[]; found: boolean }> {
  const tried = quick ? regions.slice(0, 1) : regions;
  const channels = quick ? CHANNELS.slice(0, 1) : CHANNELS;
  const texts: string[] = [];
  for (const region of tried) {
    for (const channel of channels) {
      const text = await recognizeLine(
        worker,
        prepareRegion(card, region, NUMBER_REGION_TARGET_HEIGHT, channel),
        { psm, whitelist: NUMBER_WHITELIST },
      );
      if (text) {
        texts.push(text.slice(0, 80));
      }
      if (parseCollectorNumber(text)) {
        return { texts, found: true };
      }
    }
  }
  return { texts, found: false };
}

async function readNameBanner(
  worker: Worker,
  card: HTMLCanvasElement,
  psm: PSM,
  region: { x: number; y: number; width: number; height: number } = NAME_BANNER_REGION,
): Promise<string[]> {
  const texts: string[] = [];
  for (const channel of CHANNELS) {
    const text = await recognizeLine(
      worker,
      prepareRegion(card, region, NAME_REGION_TARGET_HEIGHT, channel),
      { psm, whitelist: NAME_WHITELIST },
    );
    if (countLetters(text) >= 2) {
      texts.push(text.slice(0, 200));
    }
  }
  return texts;
}

async function rulesLetterCount(
  worker: Worker,
  card: HTMLCanvasElement,
  psm: PSM,
  region: { x: number; y: number; width: number; height: number } = RULES_TEXT_REGION,
): Promise<number> {
  let best = 0;
  for (const channel of CHANNELS) {
    const text = await recognizeLine(
      worker,
      prepareRegion(card, region, RULES_REGION_TARGET_HEIGHT, channel),
      { psm, whitelist: NAME_WHITELIST },
    );
    best = Math.max(best, countLetters(text));
  }
  return best;
}

async function battlefieldRulesLetterCount(
  worker: Worker,
  card: HTMLCanvasElement,
  psm: PSM,
): Promise<number> {
  const clockwise = rotate90(card, true);
  const counterClockwise = rotate90(card, false);
  const [cw, ccw] = await Promise.all([
    rulesLetterCount(worker, clockwise, psm, BATTLEFIELD_RULES_REGION),
    rulesLetterCount(worker, counterClockwise, psm, BATTLEFIELD_RULES_REGION),
  ]);
  return Math.max(cw, ccw);
}

function canvasToJpegFile(canvas: HTMLCanvasElement, fileName: string): Promise<File> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Falha ao exportar imagem."));
          return;
        }
        resolve(new File([blob], fileName, { type: "image/jpeg", lastModified: Date.now() }));
      },
      "image/jpeg",
      0.92,
    );
  });
}

/**
 * Confirma a orientação pelo texto das regras. A caixa de texto visual pode
 * falhar: numa foil invertida, o brilho da arte em baixo parece uma caixa
 * branca e a carta fica «upright». Lê as regras a 0° e a 180° e só roda
 * quando um dos lados produz claramente mais letras. Se a leitura for fraca
 * ou parecida, mantém a orientação que a extração já escolheu.
 */
export async function orientCardFileByRulesText(file: File): Promise<File> {
  try {
    const [tesseract, worker, img] = await Promise.all([
      import("tesseract.js"),
      getOcrWorker(),
      loadImage(file),
    ]);
    const card = toCardCanvas(img);
    if (looksEmpty(card)) {
      return file;
    }

    const flipped = rotate180(card);
    const uprightLetters = await rulesLetterCount(worker, card, tesseract.PSM.SINGLE_BLOCK);
    const flippedLetters = await rulesLetterCount(worker, flipped, tesseract.PSM.SINGLE_BLOCK);
    const sidewaysLetters = await battlefieldRulesLetterCount(worker, card, tesseract.PSM.SINGLE_BLOCK);
    const choice = chooseOrientationByRulesText(uprightLetters, flippedLetters, sidewaysLetters);
    if (choice !== "flipped") {
      return file;
    }
    return canvasToJpegFile(flipped, file.name);
  } catch {
    // Sem OCR a carta segue com a orientação visual.
    return file;
  }
}

/** Aplica `orientCardFileByRulesText` a um lote, pela ordem das cartas. */
export async function orientCardFilesByRulesText(files: File[]): Promise<File[]> {
  const oriented: File[] = [];
  for (const file of files) {
    oriented.push(await orientCardFileByRulesText(file));
  }
  return oriented;
}

/**
 * Lê uma carta já recortada (rectificada pela deteção, ou recorte simples):
 * OCR separado da faixa do nome e do número de coleção, na orientação certa.
 */
export async function readCardFromFile(file: Blob): Promise<ScanOcrReading> {
  const [tesseract, worker, img] = await Promise.all([
    import("tesseract.js"),
    getOcrWorker(),
    loadImage(file),
  ]);
  const upright = toCardCanvas(img);
  const empty = looksEmpty(upright);
  const orientations: Orientation[] = empty ? ["upright"] : likelyOrientations(upright);
  const cards = orientations.map((o) => (o === "upright" ? upright : rotate180(upright)));

  // Célula aparentemente vazia: uma só leitura rápida do número para confirmar,
  // em vez de todas as tentativas (o OCR é a parte lenta no telemóvel).
  const numberTexts: string[] = [];
  let readable = cards;
  for (const card of cards) {
    const result = await readCollectorNumber(worker, card, tesseract.PSM.SINGLE_LINE, empty);
    numberTexts.push(...result.texts);
    if (result.found) {
      readable = [card];
      break;
    }
  }

  let numberFound = numberTexts.some((t) => parseCollectorNumber(t));
  if (empty && !numberFound) {
    return { nameTexts: [], numberTexts: numberTexts.slice(0, MAX_NUMBER_TEXTS), looksEmpty: true };
  }

  // Battlefield seguro ao alto: o número e o nome ficam de lado no layout
  // portrait. Se o OCR normal falhou, tenta a carta rodada 90° nos dois sentidos.
  const battlefieldCards: HTMLCanvasElement[] = [];
  if (!numberFound && !empty) {
    for (const card of readable) {
      for (const clockwise of [true, false]) {
        const landscape = rotate90(card, clockwise);
        const result = await readCollectorNumber(
          worker,
          landscape,
          tesseract.PSM.SINGLE_LINE,
          false,
          BATTLEFIELD_NUMBER_REGIONS,
        );
        numberTexts.push(...result.texts);
        if (result.found) {
          numberFound = true;
          battlefieldCards.push(landscape);
          break;
        }
      }
      if (numberFound) {
        break;
      }
    }
  }

  // O nome só é decisivo no servidor (contra o catálogo), por isso envia todas
  // as leituras com texto suficiente.
  const nameTexts: string[] = [];
  if (battlefieldCards.length > 0) {
    for (const card of battlefieldCards) {
      nameTexts.push(
        ...(await readNameBanner(worker, card, tesseract.PSM.SINGLE_BLOCK, BATTLEFIELD_NAME_REGION)),
      );
    }
  } else {
    for (const card of readable) {
      nameTexts.push(...(await readNameBanner(worker, card, tesseract.PSM.SINGLE_BLOCK)));
    }
    if (!numberFound && !empty) {
      for (const card of readable) {
        for (const clockwise of [true, false]) {
          const landscape = rotate90(card, clockwise);
          nameTexts.push(
            ...(await readNameBanner(
              worker,
              landscape,
              tesseract.PSM.SINGLE_BLOCK,
              BATTLEFIELD_NAME_REGION,
            )),
          );
        }
      }
    }
  }

  return {
    nameTexts: nameTexts.slice(0, MAX_NAME_TEXTS),
    numberTexts: numberTexts.slice(0, MAX_NUMBER_TEXTS),
    looksEmpty: empty,
  };
}
