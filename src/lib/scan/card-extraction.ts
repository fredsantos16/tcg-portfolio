import type { Mat } from "@techstark/opencv-js";
import {
  type CardDetectionOptions,
  detectCardQuads,
  SINGLE_CARD_DETECTION,
  TABLE_PHOTO_DETECTION,
  warpCardImage,
} from "@/lib/scan/card-detection";
import { uprightCardPixels } from "@/lib/scan/card-orientation";
import { pickWarpUprightBase, resolveTablePhotoOrientations } from "@/lib/scan/table-orientation";
import { pointInQuad, type Quad, quadArea, quadCentroid, quadSize } from "@/lib/scan/card-quad";
import { CARD_ASPECT_RATIO } from "@/lib/scan/grid-layout";
import { loadOpenCv, type OpenCv } from "@/lib/scan/opencv-loader";
import type { PixelRect } from "@/lib/scan/preview-mapping";

const JPEG_QUALITY = 0.92;
/** Limite de píxeis de um canvas no Safari iOS (~16,7 MP); fotos de 24/48 MP são reduzidas. */
const MAX_WORKING_PIXELS = 12_000_000;
/** Largura da carta rectificada: no mínimo o tamanho oficial, no máximo 1,5×. */
const CARD_OUTPUT_MIN_WIDTH = 744;
const CARD_OUTPUT_MAX_WIDTH = 1116;
const OVERVIEW_LONG_SIDE = 960;
/** Margem extra à volta de cada guia (fração da guia) — a carta pode transbordar do contorno. */
export const GUIDE_CAPTURE_MARGIN = 0.15;
/** Área da carta encontrada em relação à guia: fora disto não é a carta da guia. */
const GUIDE_AREA_RATIO = { min: 0.4, max: 1.9 };

export type PhotoExtraction = {
  cards: File[];
  /** Foto reduzida com os contornos encontrados numerados, para o utilizador confirmar. */
  overview: Blob;
};

type Canvas2d = { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D };

function create2d(width: number, height: number): Canvas2d {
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

function loadImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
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

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Falha ao exportar imagem."))),
      "image/jpeg",
      JPEG_QUALITY,
    );
  });
}

export async function canvasToJpegFile(canvas: HTMLCanvasElement, fileName: string): Promise<File> {
  const blob = await canvasToBlob(canvas);
  return new File([blob], fileName, { type: "image/jpeg", lastModified: Date.now() });
}

/** Desenha a foto num canvas, reduzida se exceder o limite do iOS (a orientação EXIF é respeitada pelo browser). */
function photoToCanvas(img: HTMLImageElement): Canvas2d {
  const pixels = img.naturalWidth * img.naturalHeight;
  const scale = Math.min(1, Math.sqrt(MAX_WORKING_PIXELS / pixels));
  const target = create2d(img.naturalWidth * scale, img.naturalHeight * scale);
  target.ctx.drawImage(img, 0, 0, target.canvas.width, target.canvas.height);
  return target;
}

function matFromCanvas(cv: OpenCv, { canvas, ctx }: Canvas2d): Mat {
  return cv.matFromImageData(ctx.getImageData(0, 0, canvas.width, canvas.height));
}

/**
 * Rectifica a carta e guarda-a ao alto: se a caixa de texto ficou em cima
 * (carta virada ou deitada no sentido contrário), roda 180°.
 */
function warpToCanvas(cv: OpenCv, src: Mat, quad: Quad): HTMLCanvasElement {
  const width = Math.round(
    Math.min(CARD_OUTPUT_MAX_WIDTH, Math.max(CARD_OUTPUT_MIN_WIDTH, quadSize(quad).width)),
  );
  const height = Math.round(width / CARD_ASPECT_RATIO);
  const straightened = warpCardImage(cv, src, quad, width, height);
  const warped = uprightCardPixels(pickWarpUprightBase(straightened));
  const { canvas, ctx } = create2d(width, height);
  ctx.putImageData(new ImageData(new Uint8ClampedArray(warped.data), width, height), 0, 0);
  return canvas;
}

async function drawOverview(source: HTMLCanvasElement, quads: Quad[]): Promise<Blob> {
  const scale = Math.min(1, OVERVIEW_LONG_SIDE / Math.max(source.width, source.height));
  const { canvas, ctx } = create2d(source.width * scale, source.height * scale);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  const lineWidth = Math.max(3, Math.round(canvas.width / 220));
  quads.forEach((quad, index) => {
    ctx.beginPath();
    quad.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x * scale, p.y * scale) : ctx.lineTo(p.x * scale, p.y * scale)));
    ctx.closePath();
    ctx.lineWidth = lineWidth;
    // Aquamarine da marca (docs/branding/TOKENS.md).
    ctx.strokeStyle = "#AEEDD5";
    ctx.stroke();
    const c = quadCentroid(quad);
    const radius = lineWidth * 5;
    ctx.beginPath();
    ctx.arc(c.x * scale, c.y * scale, radius, 0, Math.PI * 2);
    ctx.fillStyle = "#002D33";
    ctx.fill();
    ctx.fillStyle = "#FFFBF3";
    ctx.font = `600 ${Math.round(radius * 1.2)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(index + 1), c.x * scale, c.y * scale);
  });
  return canvasToBlob(canvas);
}

/**
 * Foto completa da mesa (câmara nativa ou galeria): encontra até 6 cartas em
 * qualquer posição e devolve cada uma já rectificada.
 */
export async function extractCardsFromPhoto(
  photo: Blob,
  baseName = "mesa",
  options: CardDetectionOptions = TABLE_PHOTO_DETECTION,
): Promise<PhotoExtraction> {
  const [{ cv }, img] = await Promise.all([loadOpenCv(), loadImage(photo)]);
  const source = photoToCanvas(img);
  const src = matFromCanvas(cv, source);
  try {
    const quads = detectCardQuads(cv, src, options);
    const cards: File[] = [];
    const widthFor = (quad: Quad) =>
      Math.round(
        Math.min(CARD_OUTPUT_MAX_WIDTH, Math.max(CARD_OUTPUT_MIN_WIDTH, quadSize(quad).width)),
      );
    const warped = quads.map((quad) => {
      const width = widthFor(quad);
      const height = Math.round(width / CARD_ASPECT_RATIO);
      return warpCardImage(cv, src, quad, width, height);
    });
    const oriented =
      quads.length > 1
        ? resolveTablePhotoOrientations(warped)
        : warped.map((img) => uprightCardPixels(pickWarpUprightBase(img)));
    for (let i = 0; i < oriented.length; i++) {
      const { width, height } = oriented[i]!;
      const { canvas, ctx } = create2d(width, height);
      ctx.putImageData(new ImageData(new Uint8ClampedArray(oriented[i]!.data), width, height), 0, 0);
      cards.push(await canvasToJpegFile(canvas, `${baseName}-carta-${i + 1}.jpg`));
    }
    return { cards, overview: await drawOverview(source.canvas, quads) };
  } finally {
    src.delete();
  }
}

/** Escolhe, entre as cartas encontradas num recorte, a que corresponde à guia. */
function pickQuadForGuide(quads: Quad[], guide: PixelRect): Quad | null {
  const guideArea = guide.sw * guide.sh;
  const guideQuad: Quad = [
    { x: guide.sx, y: guide.sy },
    { x: guide.sx + guide.sw, y: guide.sy },
    { x: guide.sx + guide.sw, y: guide.sy + guide.sh },
    { x: guide.sx, y: guide.sy + guide.sh },
  ];
  const center = { x: guide.sx + guide.sw / 2, y: guide.sy + guide.sh / 2 };
  const scored = quads
    .filter((quad) => {
      const ratio = quadArea(quad) / guideArea;
      return ratio >= GUIDE_AREA_RATIO.min && ratio <= GUIDE_AREA_RATIO.max && pointInQuad(quadCentroid(quad), guideQuad);
    })
    .map((quad) => {
      const c = quadCentroid(quad);
      return { quad, distance: Math.hypot(c.x - center.x, c.y - center.y) };
    })
    .sort((a, b) => a.distance - b.distance);
  return scored[0]?.quad ?? null;
}

export type GuideCrop = {
  /** Recorte da guia com margem à volta. */
  canvas: HTMLCanvasElement;
  /** Posição da guia dentro do recorte. */
  guide: PixelRect;
};

/**
 * Câmara ao vivo: em cada recorte (guia + margem) procura a carta e rectifica-a.
 * Sem carta encontrada (célula vazia, pouca luz) usa o recorte exacto da guia.
 * Se o OpenCV não carregar, todas as guias caem nesse recorte simples.
 */
export async function straightenGuideCrops(crops: GuideCrop[], baseName: string): Promise<File[]> {
  let cv: OpenCv | null = null;
  try {
    ({ cv } = await loadOpenCv());
  } catch {
    cv = null;
  }
  const files: File[] = [];
  for (let i = 0; i < crops.length; i++) {
    const { canvas, guide } = crops[i];
    const name = crops.length === 1 ? `${baseName}.jpg` : `${baseName}-slot-${i + 1}.jpg`;
    let output: HTMLCanvasElement | null = null;
    if (cv) {
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (ctx) {
        const src = matFromCanvas(cv, { canvas, ctx });
        try {
          const quad = pickQuadForGuide(detectCardQuads(cv, src, SINGLE_CARD_DETECTION), guide);
          output = quad ? warpToCanvas(cv, src, quad) : null;
        } finally {
          src.delete();
        }
      }
    }
    if (!output) {
      const plain = create2d(guide.sw, guide.sh);
      plain.ctx.drawImage(canvas, guide.sx, guide.sy, guide.sw, guide.sh, 0, 0, guide.sw, guide.sh);
      output = plain.canvas;
    }
    files.push(await canvasToJpegFile(output, name));
  }
  return files;
}

/**
 * Foto de uma só carta (modo Ficheiros): rectifica a maior carta encontrada; se
 * não encontrar, devolve o ficheiro original.
 */
export async function straightenSingleCardPhoto(photo: File): Promise<File> {
  try {
    const [{ cv }, img] = await Promise.all([loadOpenCv(), loadImage(photo)]);
    const source = photoToCanvas(img);
    const src = matFromCanvas(cv, source);
    try {
      const quads = detectCardQuads(cv, src, { ...SINGLE_CARD_DETECTION, maxCards: 1 });
      if (quads.length === 0) {
        return photo;
      }
      const baseName = photo.name.replace(/\.[^.]+$/, "");
      return await canvasToJpegFile(warpToCanvas(cv, src, quads[0]), `${baseName}-carta.jpg`);
    } finally {
      src.delete();
    }
  } catch {
    return photo;
  }
}

