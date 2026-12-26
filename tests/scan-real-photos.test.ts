import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { before, describe, it } from "node:test";
import sharp from "sharp";
import type { Mat } from "@techstark/opencv-js";
import { detectCardQuads, TABLE_PHOTO_DETECTION, warpCardImage } from "../src/lib/scan/card-detection";
import { detectCardOrientation, rotateRgba180 } from "../src/lib/scan/card-orientation";
import { type Point, type Quad, pointInQuad, quadCentroid, quadSize } from "../src/lib/scan/card-quad";
import { CARD_ASPECT_RATIO } from "../src/lib/scan/grid-layout";
import type { OpenCv } from "../src/lib/scan/opencv-loader";

/**
 * Regressão com fotos reais de iPhone (mesa escura com luz branca e quente,
 * uma carta virada, pano branco, e uma carta de perto com e sem capa).
 * Os cantos certos foram marcados à mão em `ground-truth.json`.
 */

const FIXTURES = path.join(import.meta.dirname, "fixtures", "scan-photos");

/** Erro máximo de um canto, em fração do lado curto da carta. */
const MAX_CORNER_ERROR = 0.18;
/** Erro médio dos cantos (todas as cartas), em fração do lado curto. */
const MAX_MEAN_CORNER_ERROR = 0.065;
/** O centro encontrado tem de cair perto do centro certo (fração do lado curto). */
const MAX_CENTROID_OFFSET = 0.3;

type GroundTruthCard = {
  name: string;
  corners: [number, number][];
  orientation: "upright" | "flipped";
  whiteTextBox: boolean;
  knownIssue?: string;
};

const groundTruth = JSON.parse(readFileSync(path.join(FIXTURES, "ground-truth.json"), "utf8")) as {
  photos: Record<string, { cards: GroundTruthCard[] }>;
};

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

async function loadPhoto(file: string): Promise<Mat> {
  const { data, info } = await sharp(path.join(FIXTURES, file))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const mat = new cv.Mat(info.height, info.width, cv.CV_8UC4);
  mat.data.set(data);
  return mat;
}

function toQuad(corners: [number, number][]): Quad {
  return corners.map(([x, y]) => ({ x, y })) as Quad;
}

function shortSide(quad: Quad): number {
  const { width, height } = quadSize(quad);
  return Math.min(width, height);
}

/** Maior distância entre cantos correspondentes, qualquer que seja o canto inicial. */
function cornerError(found: Quad, expected: Quad): number {
  let best = Infinity;
  for (let shift = 0; shift < 4; shift++) {
    const worst = Math.max(
      ...expected.map((p: Point, i) => Math.hypot(p.x - found[(i + shift) % 4].x, p.y - found[(i + shift) % 4].y)),
    );
    best = Math.min(best, worst);
  }
  return best;
}

describe("deteção em fotos reais", () => {
  const relativeErrors: number[] = [];

  for (const [file, { cards }] of Object.entries(groundTruth.photos)) {
    it(`${file}: encontra as ${cards.length} carta(s), sem caixas a mais`, async () => {
      const photo = await loadPhoto(file);
      try {
        const found = detectCardQuads(cv, photo, TABLE_PHOTO_DETECTION);
        assert.equal(found.length, cards.length, `encontradas ${found.length}, esperadas ${cards.length}`);

        const unused = new Set(found.map((_, i) => i));
        for (const card of cards) {
          const expected = toQuad(card.corners);
          const size = shortSide(expected);
          if (card.knownIssue) {
            // Limitação conhecida: basta que a carta tenha uma caixa dentro dela.
            const index = [...unused].find((i) => pointInQuad(quadCentroid(found[i]), expected));
            assert.ok(index !== undefined, `${card.name}: nenhuma caixa dentro da carta`);
            unused.delete(index);
            continue;
          }
          const center = quadCentroid(expected);
          const index = [...unused].find((i) => {
            const c = quadCentroid(found[i]);
            return Math.hypot(c.x - center.x, c.y - center.y) <= size * MAX_CENTROID_OFFSET;
          });
          assert.ok(index !== undefined, `${card.name}: não encontrada`);
          unused.delete(index);
          const error = cornerError(found[index], expected) / size;
          relativeErrors.push(error);
          assert.ok(
            error <= MAX_CORNER_ERROR,
            `${card.name}: erro de canto ${(error * 100).toFixed(1)}% do lado curto`,
          );
        }
      } finally {
        photo.delete();
      }
    });
  }

  it("erro médio dos cantos abaixo do limite", () => {
    assert.ok(relativeErrors.length > 0);
    const mean = relativeErrors.reduce((sum, e) => sum + e, 0) / relativeErrors.length;
    assert.ok(mean <= MAX_MEAN_CORNER_ERROR, `erro médio ${(mean * 100).toFixed(1)}% do lado curto`);
  });
});

describe("orientação de cartas reais", () => {
  for (const [file, { cards }] of Object.entries(groundTruth.photos)) {
    it(`${file}: nunca vira uma carta ao contrário`, async () => {
      const photo = await loadPhoto(file);
      try {
        for (const card of cards) {
          const width = 186;
          const image = warpCardImage(cv, photo, toQuad(card.corners), width, Math.round(width / CARD_ASPECT_RATIO));
          // Os cantos começam no canto sup. esq. da foto: uma carta virada aparece ao contrário.
          const orientation = detectCardOrientation(image);
          if (card.whiteTextBox) {
            assert.equal(orientation, card.orientation, card.name);
            const opposite = card.orientation === "upright" ? "flipped" : "upright";
            assert.equal(detectCardOrientation(rotateRgba180(image)), opposite, `${card.name} rodada`);
          } else {
            // Foil (caixa de texto escura): pode ficar por decidir, mas nunca ao contrário.
            const wrong = card.orientation === "upright" ? "flipped" : "upright";
            assert.notEqual(orientation, wrong, card.name);
          }
        }
      } finally {
        photo.delete();
      }
    });
  }
});
