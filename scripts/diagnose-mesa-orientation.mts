/**
 * Traces orientation decisions per card on a table photo (dev diagnostic).
 * Usage: npx tsx scripts/diagnose-mesa-orientation.mts [path-to-jpg]
 */
import path from "node:path";
import { createRequire } from "node:module";
import sharp from "sharp";
import type { Mat } from "@techstark/opencv-js";
import { detectCardQuads, TABLE_PHOTO_DETECTION, warpCardImage } from "../src/lib/scan/card-detection.ts";
import { exportRectifiedCardPixels } from "../src/lib/scan/card-export.ts";
import {
  compositeUprightScore,
  detectCardOrientation,
  nameBannerStdDev,
  rotateRgba180,
  uprightCardPixels,
} from "../src/lib/scan/card-orientation.ts";
import { rotateQuad180 } from "../src/lib/scan/card-quad.ts";
import { CARD_ASPECT_RATIO } from "../src/lib/scan/grid-layout.ts";
import type { OpenCv } from "../src/lib/scan/opencv-loader.ts";

const defaultPhoto = path.join(
  import.meta.dirname,
  "../tests/fixtures/scan-photos/frederico-mesa-2026-12-26.jpg",
);
const PHOTO = process.argv[2] ?? defaultPhoto;

const require = createRequire(import.meta.url);
const mod = require("@techstark/opencv-js") as OpenCv & { onRuntimeInitialized?: () => void };
if (typeof mod.Mat !== "function") {
  await new Promise<void>((resolve) => {
    mod.onRuntimeInitialized = () => resolve();
  });
}
const cv = mod;

async function loadPhoto(): Promise<Mat> {
  const { data, info } = await sharp(PHOTO).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const mat = new cv.Mat(info.height, info.width, cv.CV_8UC4);
  mat.data.set(data);
  return mat;
}

function pixelDigest(a: Uint8ClampedArray, b: Uint8ClampedArray): boolean {
  return a.length === b.length && a[0] === b[0] && a[Math.floor(a.length / 2)] === b[Math.floor(b.length / 2)];
}

const photo = await loadPhoto();
try {
  const quads = detectCardQuads(cv, photo, TABLE_PHOTO_DETECTION);
  const width = 744;
  const height = Math.round(width / CARD_ASPECT_RATIO);
  const warps = quads.map((q) => warpCardImage(cv, photo, q, width, height));

  console.log(`Photo: ${PHOTO}`);
  console.log(`Cards detected: ${warps.length}\n`);

  for (let i = 0; i < warps.length; i++) {
    const w = warps[i]!;
    const r = rotateRgba180(w);
    const quad = quads[i]!;
    const primary = uprightCardPixels(warpCardImage(cv, photo, quad, width, height));
    const alt = uprightCardPixels(warpCardImage(cv, photo, rotateQuad180(quad), width, height));
    const exported = exportRectifiedCardPixels(cv, photo, quad, width, height);
    console.log(`--- Card ${i + 1} ---`);
    console.log({
      warpDetect: detectCardOrientation(w),
      nameWarp: +nameBannerStdDev(w).toFixed(1),
      nameRot: +nameBannerStdDev(r).toFixed(1),
      homographyPrimary: +compositeUprightScore(primary).toFixed(1),
      homographyAlt: +compositeUprightScore(alt).toFixed(1),
      pickedAlt: !pixelDigest(exported.data, primary.data),
      exportedDetect: detectCardOrientation(exported),
      nameExported: +nameBannerStdDev(exported).toFixed(1),
    });
  }

  console.log("\n--- Exported batch (dual homography) ---");
  for (let i = 0; i < warps.length; i++) {
    const exp = exportRectifiedCardPixels(cv, photo, quads[i]!, width, height);
    console.log(
      `Card ${i + 1}: finalDetect=${detectCardOrientation(exp)} name=${+nameBannerStdDev(exp).toFixed(1)}`,
    );
  }
} finally {
  photo.delete();
}