import path from "node:path";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { before, it } from "node:test";
import sharp from "sharp";
import type { Mat } from "@techstark/opencv-js";
import { detectCardQuads, TABLE_PHOTO_DETECTION, warpCardImage } from "../src/lib/scan/card-detection";
import { exportRectifiedCardPixels } from "../src/lib/scan/card-export";
import { rotateQuad180 } from "../src/lib/scan/card-quad";
import {
  compositeUprightScore,
  detectCardOrientation,
  nameBannerStdDev,
  uprightCardPixels,
} from "../src/lib/scan/card-orientation";
import { CARD_ASPECT_RATIO } from "../src/lib/scan/grid-layout";
import type { OpenCv } from "../src/lib/scan/opencv-loader";

/** Regressão da mesa de 26/12/2026 (Sabotage no canto — reportada ao contrário em produção). */
const PHOTO = path.join(import.meta.dirname, "fixtures", "scan-photos", "frederico-mesa-2026-12-26.jpg");

let cv: OpenCv;

before(async () => {
  const require = createRequire(import.meta.url);
  const mod = require("@techstark/opencv-js") as OpenCv & { onRuntimeInitialized?: () => void };
  if (typeof mod.Mat !== "function") {
    await new Promise<void>((resolve) => {
      mod.onRuntimeInitialized = () => resolve();
    });
  }
  cv = mod;
});

async function loadPhoto(): Promise<Mat> {
  const { data, info } = await sharp(PHOTO).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const mat = new cv.Mat(info.height, info.width, cv.CV_8UC4);
  mat.data.set(data);
  return mat;
}

it("mesa Frederico 26/12: Sabotage (carta 1) fica ao alto após rectificação", async () => {
  const photo = await loadPhoto();
  try {
    const quads = detectCardQuads(cv, photo, TABLE_PHOTO_DETECTION);
    assert.ok(quads.length >= 1, "esperava pelo menos uma carta");
    const width = 744;
    const height = Math.round(width / CARD_ASPECT_RATIO);
    const upright = exportRectifiedCardPixels(cv, photo, quads[0]!, width, height);
    assert.equal(detectCardOrientation(upright), "upright");
    assert.ok(nameBannerStdDev(upright) >= 22);

    const misQuad = rotateQuad180(quads[0]!);
    const fixedFromBadQuad = exportRectifiedCardPixels(cv, photo, misQuad, width, height);
    assert.equal(detectCardOrientation(fixedFromBadQuad), "upright");
    assert.ok(nameBannerStdDev(fixedFromBadQuad) >= 22);

    const alsoFromGoodQuad = exportRectifiedCardPixels(cv, photo, quads[0]!, width, height);
    assert.equal(detectCardOrientation(alsoFromGoodQuad), "upright");

    const allWarped = quads.map((quad) => warpCardImage(cv, photo, quad, width, height));
    const exported = quads.map((quad) => exportRectifiedCardPixels(cv, photo, quad, width, height));
    for (let i = 0; i < exported.length; i++) {
      const img = exported[i]!;
      assert.notEqual(detectCardOrientation(img), "flipped", `carta ${i + 1} exportada flipped`);
      const raw = allWarped[i]!;
      const rot = compositeUprightScore(raw);
      const fixed = compositeUprightScore(img);
      assert.ok(fixed >= rot - 2, `carta ${i + 1}: score exportado não pior que warp`);
    }
    const card6 = exported[5]!;
    assert.equal(detectCardOrientation(card6), "upright");
    assert.ok(nameBannerStdDev(card6) >= 50, "carta 6 (Decree no mosaico) mantém faixa do nome forte");
  } finally {
    photo.delete();
  }
});