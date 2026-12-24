import {
  computeTableGridCells,
  normalizedRectToPixels,
  TABLE_GRID_SLOTS,
} from "@/lib/scan/grid-layout";

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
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

function canvasToJpegFile(
  canvas: HTMLCanvasElement,
  fileName: string,
): Promise<File> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Falha ao exportar recorte."));
          return;
        }
        resolve(
          new File([blob], fileName, {
            type: "image/jpeg",
            lastModified: Date.now(),
          }),
        );
      },
      "image/jpeg",
      0.92,
    );
  });
}

/**
 * Recorta uma foto de mesa nas 6 células da grelha 2×3.
 */
export async function cropTableGridFromFile(
  source: File | Blob,
  baseName = "mesa",
): Promise<File[]> {
  const file =
    source instanceof File
      ? source
      : new File([source], "mesa.jpg", { type: "image/jpeg" });
  const img = await loadImageFromFile(file);
  const cells = computeTableGridCells();
  const files: File[] = [];

  for (let i = 0; i < TABLE_GRID_SLOTS; i++) {
    const { sx, sy, sw, sh } = normalizedRectToPixels(
      cells[i],
      img.naturalWidth,
      img.naturalHeight,
    );
    const canvas = document.createElement("canvas");
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas indisponível.");
    }
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    const slot = i + 1;
    files.push(await canvasToJpegFile(canvas, `${baseName}-slot-${slot}.jpg`));
  }

  return files;
}

export async function cropTableGridFromCanvas(
  canvas: HTMLCanvasElement,
  baseName = "mesa",
): Promise<File[]> {
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, "image/jpeg", 0.92);
  });
  if (!blob) {
    throw new Error("Não foi possível capturar a mesa.");
  }
  return cropTableGridFromFile(blob, baseName);
}