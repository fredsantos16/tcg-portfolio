import {
  fitScanUploadSize,
  SCAN_UPLOAD_MAX_WIDTH,
  scanUploadAttempts,
} from "@/lib/scan/scan-upload";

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

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Falha ao comprimir a imagem."))),
      "image/jpeg",
      quality,
    );
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function drawScaled(
  img: HTMLImageElement,
  maxWidth: number,
): HTMLCanvasElement {
  const size = fitScanUploadSize(
    img.naturalWidth || img.width,
    img.naturalHeight || img.height,
    maxWidth,
  );
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas indisponível.");
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, size.width, size.height);
  return canvas;
}

/**
 * Reencoda a carta para o POST do scan: JPEG, largura ≤ 744 px, e data URL
 * dentro do orçamento do lote. O OCR já foi feito sobre o ficheiro original.
 */
export async function encodeScanUploadFile(
  file: Blob,
  dataUrlBudget: number,
): Promise<{ dataUrl: string; mimeType: "image/jpeg" }> {
  const img = await loadImage(file);
  let lastDataUrl = "";
  for (const attempt of scanUploadAttempts()) {
    const canvas = drawScaled(img, attempt.maxWidth);
    const blob = await canvasToJpegBlob(canvas, attempt.quality);
    const dataUrl = await blobToDataUrl(blob);
    lastDataUrl = dataUrl;
    if (dataUrl.length <= dataUrlBudget) {
      return { dataUrl, mimeType: "image/jpeg" };
    }
  }
  if (!lastDataUrl) {
    const canvas = drawScaled(img, SCAN_UPLOAD_MAX_WIDTH);
    const blob = await canvasToJpegBlob(canvas, 0.58);
    lastDataUrl = await blobToDataUrl(blob);
  }
  return { dataUrl: lastDataUrl, mimeType: "image/jpeg" };
}