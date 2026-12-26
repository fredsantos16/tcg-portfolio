/**
 * Traces orientation decisions per card on a table photo (dev diagnostic).
 * Usage: npx tsx scripts/diagnose-mesa-orientation.mts [path-to-jpg]
 */
import path from "node:path";
import { createRequire } from "node:module";
import sharp from "sharp";
import type { Mat } from "@techstark/opencv-js";
import { detectCardQuads, TABLE_PHOTO_DETECTION, warpCardImage } from "../src/lib/scan/card-detection.ts";
import {
  detectCardOrientation,
  nameBannerStdDev,
  rotateRgba180,
  traceOrientationDecision,
  uprightCardPixels,
} from "../src/lib/scan/card-orientation.ts";
import { resolveTablePhotoOrientations } from "../src/lib/scan/table-orientation.ts";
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
    const trace = traceOrientationDecision(w);
    const exported = uprightCardPixels(w);
    console.log(`--- Card ${i + 1} ---`);
    console.log({
      warpDetect: detectCardOrientation(w),
      nameWarp: +nameBannerStdDev(w).toFixed(1),
      nameRot: +nameBannerStdDev(r).toFixed(1),
      trace,
      exportedDetect: detectCardOrientation(exported),
      nameExported: +nameBannerStdDev(exported).toFixed(1),
      rotated: !pixelDigest(exported.data, w.data),
    });
  }

  const batch = resolveTablePhotoOrientations(warps);
  console.log("\n--- Exported batch ---");
  for (let i = 0; i < warps.length; i++) {
    console.log(
      `Card ${i + 1}: finalDetect=${detectCardOrientation(batch[i]!)} name=${+nameBannerStdDev(batch[i]!).toFixed(1)}`,
    );
  }
} finally {
  photo.delete();
}