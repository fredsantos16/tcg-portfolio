import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import type { Mat } from "@techstark/opencv-js";
import {
  detectCardQuads,
  SINGLE_CARD_DETECTION,
  TABLE_PHOTO_DETECTION,
  warpCardImage,
} from "../src/lib/scan/card-detection";
import { type Point, type Quad, quadCentroid, quadSize } from "../src/lib/scan/card-quad";
import type { OpenCv } from "../src/lib/scan/opencv-loader";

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

type Rgb = [number, number, number];

/** Carta sintética com a estrutura de uma Riftbound: borda preta, moldura, arte, faixa, caixa de texto. */
function drawSyntheticCard(seed: number): Mat {
  const w = 372;
  const h = 520;
  const card = new cv.Mat(h, w, cv.CV_8UC4, new cv.Scalar(12, 12, 12, 255));
  const rect = (x0: number, y0: number, x1: number, y1: number, [r, g, b]: Rgb) =>
    cv.rectangle(
      card,
      new cv.Point(Math.round(x0 * w), Math.round(y0 * h)),
      new cv.Point(Math.round(x1 * w), Math.round(y1 * h)),
      new cv.Scalar(r, g, b, 255),
      -1,
    );
  rect(0.052, 0.038, 0.948, 0.935, [150, 105, 45]);
  rect(0.065, 0.046, 0.935, 0.545, [90 + (seed * 37) % 120, 60 + (seed * 53) % 100, 50 + (seed * 71) % 120]);
  for (let i = 0; i < 6; i++) {
    const x = 0.1 + ((seed * 13 + i * 29) % 60) / 100;
    const y = 0.08 + ((seed * 7 + i * 17) % 35) / 100;
    rect(x, y, x + 0.15, y + 0.08, [(seed * 31 + i * 50) % 255, (i * 80) % 255, (seed * 11) % 255]);
  }
  rect(0.065, 0.545, 0.935, 0.627, [215, 105, 30]);
  rect(0.065, 0.63, 0.935, 0.925, [232, 222, 204]);
  return card;
}

/** Desenha cartas numa mesa com ruído, cada uma nos 4 cantos indicados. */
function renderScene(width: number, height: number, table: Rgb, quads: Quad[]): Mat {
  const scene = new cv.Mat(height, width, cv.CV_8UC4, new cv.Scalar(table[0], table[1], table[2], 255));
  let seed = 12345;
  const data = scene.data;
  for (let i = 0; i < data.length; i += 4) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const n = ((seed >> 16) % 13) - 6;
    data[i] = Math.max(0, Math.min(255, data[i] + n));
    data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + n));
    data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + n));
  }
  quads.forEach((quad, i) => {
    const card = drawSyntheticCard(i + 1);
    const src = cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, card.cols, 0, card.cols, card.rows, 0, card.rows]);
    const dst = cv.matFromArray(4, 1, cv.CV_32FC2, quad.flatMap((p) => [p.x, p.y]));
    const m = cv.getPerspectiveTransform(src, dst);
    const warped = new cv.Mat();
    cv.warpPerspective(card, warped, m, new cv.Size(width, height), cv.INTER_LINEAR, cv.BORDER_CONSTANT, new cv.Scalar(0, 0, 0, 0));
    const mask = cv.Mat.zeros(height, width, cv.CV_8UC1);
    const pts = cv.matFromArray(4, 1, cv.CV_32SC2, quad.flatMap((p) => [Math.round(p.x), Math.round(p.y)]));
    const polys = new cv.MatVector();
    polys.push_back(pts);
    cv.fillPoly(mask, polys, new cv.Scalar(255));
    warped.copyTo(scene, mask);
    [card, src, dst, m, warped, mask, pts, polys].forEach((x) => x.delete());
  });
  const blurred = new cv.Mat();
  cv.GaussianBlur(scene, blurred, new cv.Size(3, 3), 0);
  scene.delete();
  return blurred;
}

/** Carta ao alto centrada em (cx, cy), com largura `w`, rodada e com leve perspetiva. */
function placedCard(cx: number, cy: number, w: number, rotationDeg = 0, keystone = 0): Quad {
  const h = w / (744 / 1039);
  const corners: Point[] = [
    { x: -w / 2 + keystone, y: -h / 2 },
    { x: w / 2 - keystone, y: -h / 2 },
    { x: w / 2, y: h / 2 },
    { x: -w / 2, y: h / 2 },
  ];
  const a = (rotationDeg * Math.PI) / 180;
  return corners.map((p) => ({
    x: cx + p.x * Math.cos(a) - p.y * Math.sin(a),
    y: cy + p.x * Math.sin(a) + p.y * Math.cos(a),
  })) as Quad;
}

function cornerError(found: Quad, expected: Quad): number {
  // Compara como conjuntos: a ordem pode estar rodada 180° (o OCR resolve).
  return Math.max(
    ...expected.map((e) => Math.min(...found.map((f) => Math.hypot(f.x - e.x, f.y - e.y)))),
  );
}

function matchAll(found: Quad[], expected: Quad[], tolerance: number) {
  assert.equal(found.length, expected.length);
  for (const e of expected) {
    const c = quadCentroid(e);
    const best = found
      .map((f) => ({ f, d: Math.hypot(quadCentroid(f).x - c.x, quadCentroid(f).y - c.y) }))
      .sort((a, b) => a.d - b.d)[0];
    assert.ok(cornerError(best.f, e) < tolerance, `cornerError(best.f, e) = ${cornerError(best.f, e)}`);
  }
}

function gridLayout(width: number, height: number, cardWidth: number, gap: number, jitter = 0): Quad[] {
  const cardHeight = cardWidth / (744 / 1039);
  const x0 = (width - (3 * cardWidth + 2 * gap)) / 2 + cardWidth / 2;
  const y0 = (height - (2 * cardHeight + gap)) / 2 + cardHeight / 2;
  const quads: Quad[] = [];
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 3; c++) {
      const k = r * 3 + c;
      quads.push(
        placedCard(
          x0 + c * (cardWidth + gap) + ((k * 7) % 5 - 2) * jitter,
          y0 + r * (cardHeight + gap) + ((k * 3) % 5 - 2) * jitter,
          cardWidth,
          ((k * 5) % 7) - 3,
          k % 2 === 0 ? 4 : 0,
        ),
      );
    }
  }
  return quads;
}

describe("detectCardQuads", () => {
  it("encontra 6 cartas separadas numa mesa escura, em ordem de leitura", () => {
    const expected = gridLayout(1600, 1200, 300, 60, 6);
    const scene = renderScene(1600, 1200, [44, 42, 40], expected);
    const found = detectCardQuads(cv, scene, TABLE_PHOTO_DETECTION);
    scene.delete();
    matchAll(found, expected, 14);
    const centroids = found.map(quadCentroid);
    assert.ok(centroids[0].y < centroids[3].y, `centroids[0].y = ${centroids[0].y}`);
    assert.ok(centroids[0].x < centroids[1].x, `centroids[0].x = ${centroids[0].x}`);
    assert.ok(centroids[1].x < centroids[2].x, `centroids[1].x = ${centroids[1].x}`);
  });

  it("funciona numa mesa clara (madeira) e numa foto em retrato", () => {
    const expected = gridLayout(1200, 1600, 330, 50, 4);
    const scene = renderScene(1200, 1600, [150, 112, 74], expected);
    const found = detectCardQuads(cv, scene, TABLE_PHOTO_DETECTION);
    scene.delete();
    matchAll(found, expected, 14);
  });

  it("separa cartas encostadas lado a lado", () => {
    const expected = gridLayout(1600, 1200, 300, 0);
    const straight = expected.map((q) => {
      const c = quadCentroid(q);
      return placedCard(c.x, c.y, 300);
    });
    const scene = renderScene(1600, 1200, [44, 42, 40], straight);
    const found = detectCardQuads(cv, scene, TABLE_PHOTO_DETECTION);
    scene.delete();
    matchAll(found, straight, 24);
  });

  it("encontra uma carta deitada (rodada 90°) como carta ao alto", () => {
    const quad = placedCard(500, 400, 260, 90);
    const scene = renderScene(1000, 800, [44, 42, 40], [quad]);
    const found = detectCardQuads(cv, scene, TABLE_PHOTO_DETECTION);
    scene.delete();
    assert.equal(found.length, 1);
    const { width, height } = quadSize(found[0]);
    assert.ok(width < height, `width = ${width}`);
    assert.ok(cornerError(found[0], quad) < 12, `cornerError(found[0], quad) = ${cornerError(found[0], quad)}`);
  });

  it("não inventa cartas numa mesa vazia", () => {
    const scene = renderScene(1600, 1200, [44, 42, 40], []);
    assert.equal(detectCardQuads(cv, scene, TABLE_PHOTO_DETECTION).length, 0);
    scene.delete();
  });

  it("modo uma carta: encontra a carta que transborda pouco do recorte", () => {
    const quad = placedCard(260, 350, 400, 3, 6);
    const scene = renderScene(520, 700, [44, 42, 40], [quad]);
    const found = detectCardQuads(cv, scene, SINGLE_CARD_DETECTION);
    scene.delete();
    assert.ok(found.length >= 1);
    assert.ok(cornerError(found[0], quad) < 12, `cornerError(found[0], quad) = ${cornerError(found[0], quad)}`);
  });
});

describe("warpCardImage", () => {
  it("rectifica a carta: a faixa do nome fica na posição oficial", () => {
    const quad = placedCard(500, 400, 300, 8, 10);
    const scene = renderScene(1000, 800, [44, 42, 40], [quad]);
    const out = warpCardImage(cv, scene, quad, 372, 520);
    scene.delete();
    const pixel = (x: number, y: number) => {
      const i = (Math.round(y * out.height) * out.width + Math.round(x * out.width)) * 4;
      return [out.data[i], out.data[i + 1], out.data[i + 2]];
    };
    const [r, g, b] = pixel(0.5, 0.585);
    assert.ok(r > 180, `r = ${r}`);
    assert.ok(g < 140, `g = ${g}`);
    assert.ok(b < 80, `b = ${b}`);
    assert.ok(pixel(0.5, 0.75)[0] > 200, `pixel(0.5, 0.75)[0] = ${pixel(0.5, 0.75)[0]}`);
  });
});
