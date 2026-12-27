import {
  GUIDE_CAPTURE_MARGIN,
  type GuideCrop,
  straightenGuideCrops,
} from "@/lib/scan/card-extraction";
import type { NormalizedRect } from "@/lib/scan/grid-layout";
import { expandPixelRect, mapPreviewRectToSource } from "@/lib/scan/preview-mapping";

/**
 * Captura o frame actual da câmara nas zonas das guias desenhadas por cima do
 * `<video>` (que usa `object-fit: cover`), com margem à volta de cada guia, e
 * rectifica a carta encontrada em cada uma.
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
  const crops: GuideCrop[] = guides.map((guide) => {
    const { outer, inner } = expandPixelRect(
      mapPreviewRectToSource(guide, box, source, "cover"),
      GUIDE_CAPTURE_MARGIN,
      source,
    );
    const canvas = document.createElement("canvas");
    canvas.width = outer.sw;
    canvas.height = outer.sh;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) {
      throw new Error("Canvas indisponível.");
    }
    ctx.drawImage(video, outer.sx, outer.sy, outer.sw, outer.sh, 0, 0, outer.sw, outer.sh);
    return { canvas, guide: inner };
  });
  const cards = await straightenGuideCrops(crops, baseName);
  const { orientCardFilesByRulesText } = await import("@/lib/scan/ocr-browser");
  return orientCardFilesByRulesText(cards);
}
