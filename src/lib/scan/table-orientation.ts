import {
  nameBannerStdDev,
  rotateRgba180,
  uprightCardPixels,
} from "@/lib/scan/card-orientation";
import type { RgbaPixels } from "@/lib/scan/image-preprocess";

const TABLE_NAME_TIE = 2;
/** Carta com score de nome muito abaixo do lote — warp ou polaridade provavelmente errados. */
const BATCH_OUTLIER_RATIO = 0.72;
const BATCH_OUTLIER_GAIN = 8;

/** Escolhe 0° vs 180° no warp antes das heurísticas da caixa branca (foils). */
export function pickWarpUprightBase<T extends RgbaPixels>(warp: T): T {
  const rotated = rotateRgba180(warp);
  const nameAsIs = nameBannerStdDev(warp);
  const nameRot = nameBannerStdDev(rotated);
  if (nameRot >= nameAsIs + TABLE_NAME_TIE) {
    return rotated;
  }
  if (nameAsIs >= nameRot + TABLE_NAME_TIE) {
    return warp;
  }
  return warp;
}

/**
 * Rectifica polaridade de todas as cartas de uma foto de mesa: nome primeiro,
 * depois caixa branca/número, depois consenso relativo ao lote.
 */
export function resolveTablePhotoOrientations<T extends RgbaPixels>(images: T[]): T[] {
  if (images.length === 0) {
    return [];
  }

  const oriented = images.map((warp) => uprightCardPixels(pickWarpUprightBase(warp)));
  if (images.length === 1) {
    return oriented;
  }

  const nameScores = oriented.map((img) => nameBannerStdDev(img));
  const sorted = [...nameScores].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
  const minGood = Math.max(18, median * BATCH_OUTLIER_RATIO);

  return oriented.map((img, index) => {
    const score = nameScores[index]!;
    if (score >= minGood) {
      return img;
    }
    const altBase = pickWarpUprightBase(rotateRgba180(images[index]!));
    const alt = uprightCardPixels(altBase);
    const altScore = nameBannerStdDev(alt);
    if (altScore > score + BATCH_OUTLIER_GAIN && altScore >= minGood) {
      return alt;
    }
    return img;
  });
}