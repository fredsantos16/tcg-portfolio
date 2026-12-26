import {
  nameBannerStdDev,
  rotateRgba180,
  uprightCardPixels,
} from "@/lib/scan/card-orientation";
import type { RgbaPixels } from "@/lib/scan/image-preprocess";

/** Corrige orientação de todas as cartas de uma foto de mesa (consenso suave). */
export function resolveTablePhotoOrientations<T extends RgbaPixels>(images: T[]): T[] {
  if (images.length === 0) {
    return [];
  }

  const oriented = images.map((img) => uprightCardPixels(img));
  const nameScores = oriented.map((img) => nameBannerStdDev(img));
  const sorted = [...nameScores].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] ?? 0;

  return oriented.map((img, index) => {
    const score = nameScores[index]!;
    const minGood = Math.max(22, median * 0.72);
    if (score >= minGood) {
      return img;
    }
    const retry = uprightCardPixels(rotateRgba180(images[index]!));
    const retryScore = nameBannerStdDev(retry);
    if (retryScore > score + 10 && retryScore >= minGood) {
      return retry;
    }
    return img;
  });
}