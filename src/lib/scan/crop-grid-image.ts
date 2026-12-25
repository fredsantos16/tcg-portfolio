import {
  computeTableGridCells,
  type NormalizedRect,
  TABLE_PREVIEW_ASPECT_RATIO,
} from "@/lib/scan/grid-layout";
import {
  mapPreviewRectToSource,
  mapRectForStillImage,
  type PixelRect,
} from "@/lib/scan/preview-mapping";

const JPEG_QUALITY = 0.92;

function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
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

function canvasToJpegFile(canvas: HTMLCanvasElement, fileName: string): Promise<File> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Falha ao exportar recorte."));
          return;
        }
        resolve(new File([blob], fileName, { type: "image/jpeg", lastModified: Date.now() }));
      },
      "image/jpeg",
      JPEG_QUALITY,
    );
  });
}

async function cropRects(
  source: CanvasImageSource,
  rects: PixelRect[],
  fileNameForIndex: (index: number) => string,
): Promise<File[]> {
  const files: File[] = [];
  for (let i = 0; i < rects.length; i++) {
    const { sx, sy, sw, sh } = rects[i];
    const canvas = document.createElement("canvas");
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas indisponível.");
    }
    ctx.drawImage(source, sx, sy, sw, sh, 0, 0, sw, sh);
    files.push(await canvasToJpegFile(canvas, fileNameForIndex(i)));
  }
  return files;
}

/**
 * Recorta do frame actual da câmara exactamente as zonas das guias desenhadas
 * por cima do `<video>` (que usa `object-fit: cover`).
 *
 * As dimensões são lidas no momento da captura: `videoWidth/Height` mudam
 * quando o iPhone roda (a stream passa a 9:16 em retrato).
 */
export async function captureGuidesFromVideo(
  video: HTMLVideoElement,
  guides: NormalizedRect[],
  baseName: string,
): Promise<File[]> {
  const source = { width: video.videoWidth, height: video.videoHeight };
  const box = { width: video.clientWidth, height: video.clientHeight };
  const rects = guides.map((guide) => mapPreviewRectToSource(guide, box, source, "cover"));
  return cropRects(video, rects, (i) =>
    guides.length === 1 ? `${baseName}.jpg` : `${baseName}-slot-${i + 1}.jpg`,
  );
}

/**
 * Recorta uma foto de mesa enviada como ficheiro nas 6 células, como se a foto
 * fosse mostrada na mesma caixa da pré-visualização da Mesa 2×3.
 */
export async function cropTableGridFromFile(source: Blob, baseName = "mesa"): Promise<File[]> {
  const img = await loadImageFromBlob(source);
  const size = { width: img.naturalWidth, height: img.naturalHeight };
  const rects = computeTableGridCells().map((cell) =>
    mapRectForStillImage(cell, size, TABLE_PREVIEW_ASPECT_RATIO),
  );
  return cropRects(img, rects, (i) => `${baseName}-slot-${i + 1}.jpg`);
}
