import { uprightCardPixels } from "@/lib/scan/card-orientation";
import type { RgbaPixels } from "@/lib/scan/image-preprocess";

/**
 * Orientação de todas as cartas numa foto de mesa.
 * Cada recorte é decidido de forma independente em `uprightCardPixels` (sem
 * consenso de lote — o passo #27 `pickWarpUprightBase` / mediana invertia cartas já correctas).
 */
export function resolveTablePhotoOrientations<T extends RgbaPixels>(images: T[]): T[] {
  return images.map((warp) => uprightCardPixels(warp));
}