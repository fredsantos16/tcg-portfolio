import type { Mat } from "@techstark/opencv-js";
import { warpCardImage, type RgbaImage } from "@/lib/scan/card-detection";
import {
  ORIENTATION_COMPOSITE_MARGIN,
  compositeUprightScore,
  uprightCardPixels,
} from "@/lib/scan/card-orientation";
import { rotateQuad180, type Quad } from "@/lib/scan/card-quad";
import type { OpenCv } from "@/lib/scan/opencv-loader";

/**
 * Rectifica a carta e escolhe a polaridade da homografia: `orderQuadCorners` pode
 * deixar a carta a 180° no warp. Rodar 180° os píxeis ≠ inverter cantos na
 * perspectiva — comparam-se as duas homografias com a mesma pontuação SSOT.
 */
export function exportRectifiedCardPixels(
  cv: OpenCv,
  src: Mat,
  quad: Quad,
  width: number,
  height: number,
): RgbaImage {
  const primary = uprightCardPixels(warpCardImage(cv, src, quad, width, height));
  const alternate = uprightCardPixels(
    warpCardImage(cv, src, rotateQuad180(quad), width, height),
  );
  const scorePrimary = compositeUprightScore(primary);
  const scoreAlternate = compositeUprightScore(alternate);
  if (scoreAlternate >= scorePrimary + ORIENTATION_COMPOSITE_MARGIN) {
    return alternate;
  }
  return primary;
}