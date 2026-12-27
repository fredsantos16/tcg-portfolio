import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { before, describe, it } from "node:test";
import sharp from "sharp";
import { createWorker, PSM } from "tesseract.js";
import type { Mat } from "@techstark/opencv-js";
import { warpCardImage } from "../src/lib/scan/card-detection";
import { detectCardOrientation } from "../src/lib/scan/card-orientation";
import type { Quad } from "../src/lib/scan/card-quad";
import { countLetters } from "../src/lib/scan/fuzzy-name";
import { CARD_ASPECT_RATIO } from "../src/lib/scan/grid-layout";
import { binarizeForText, toGrayscale, toWhiteness } from "../src/lib/scan/image-preprocess";
import type { OpenCv } from "../src/lib/scan/opencv-loader";
import {
  chooseOrientationByRulesText,
  RULES_TEXT_REGION,
} from "../src/lib/scan/rules-orientation";

/**
 * Foils cuja caixa de texto não é branca: a orientação visual fica por decidir.
 * O texto das regras, lido nas duas orientações, tem de as pôr ao alto.
 */
const CARDS = [
  {
    name: "Sett, The Boss",
    url: "https://cmsassets.rgpub.io/sanity/images/dsfx7636/game_data_live/b132becb843b2cf418cb110ead64758f49f51554-744x1039.png",
  },
  {
    name: "Sabotage",
    url: "https://cmsassets.rgpub.io/sanity/images/dsfx7636/game_data_live/70f186b85fd224ee23dcf64957f0fab835d28040-744x1039.png",
  },
];

async function rulesLetters(
  card: Buffer,
  worker: Awaited<ReturnType<typeof createWorker>>,
  channel: (pixels: { data: Uint8ClampedArray; width: number; height: number }) => Uint8Array = toWhiteness,
): Promise<number> {
  const width = 744;
  const height = 1039;
  const left = Math.round(RULES_TEXT_REGION.x * width);
  const top = Math.round(RULES_TEXT_REGION.y * height);
  const cropW = Math.round(RULES_TEXT_REGION.width * width);
  const cropH = Math.round(RULES_TEXT_REGION.height * height);
  const { data, info } = await sharp(card)
    .extract({ left, top, width: cropW, height: cropH })
    .resize({ height: 200 })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const pixels = { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
  const binary = binarizeForText(channel(pixels));
  const rgba = Buffer.alloc(info.width * info.height * 4);
  for (let i = 0; i < binary.length; i++) {
    rgba[i * 4] = binary[i]!;
    rgba[i * 4 + 1] = binary[i]!;
    rgba[i * 4 + 2] = binary[i]!;
    rgba[i * 4 + 3] = 255;
  }
  const png = await sharp(rgba, { raw: { width: info.width, height: info.height, channels: 4 } })
    .extend({ top: 16, bottom: 16, left: 16, right: 16, background: "#ffffff" })
    .png()
    .toBuffer();
  const result = await worker.recognize(png);
  return countLetters(result.data.text ?? "");
}

/** Igual ao browser: fica com o canal (brancura ou cinzento) que leu mais letras. */
async function bestRulesLetters(
  card: Buffer,
  worker: Awaited<ReturnType<typeof createWorker>>,
): Promise<number> {
  const white = await rulesLetters(card, worker, toWhiteness);
  const gray = await rulesLetters(card, worker, toGrayscale);
  return Math.max(white, gray);
}

describe("orientação de foils pelo texto das regras", () => {
  it("Sett e Sabotage rodados 180° voltam a ler-se ao alto", async () => {
    const worker = await createWorker("eng");
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
      tessedit_char_whitelist:
        "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz',-.! ",
    });
    try {
      for (const card of CARDS) {
        const response = await fetch(card.url);
        assert.equal(response.ok, true, card.name);
        const upright = await sharp(Buffer.from(await response.arrayBuffer()))
          .resize(744, 1039, { fit: "fill" })
          .jpeg({ quality: 85 })
          .toBuffer();
        const flipped = await sharp(upright).rotate(180).jpeg({ quality: 85 }).toBuffer();
        const uprightLetters = await rulesLetters(upright, worker);
        const flippedAsIs = await rulesLetters(flipped, worker);
        const flippedTurned = await rulesLetters(
          await sharp(flipped).rotate(180).jpeg({ quality: 85 }).toBuffer(),
          worker,
        );
        assert.equal(
          chooseOrientationByRulesText(uprightLetters, await rulesLetters(await sharp(upright).rotate(180).jpeg({ quality: 85 }).toBuffer(), worker)),
          "upright",
          `${card.name} ao alto`,
        );
        assert.equal(
          chooseOrientationByRulesText(flippedAsIs, flippedTurned),
          "flipped",
          `${card.name} a 180° (${flippedAsIs} vs ${flippedTurned} letras)`,
        );
      }
    } finally {
      await worker.terminate();
    }
  });
});

const FIXTURES = path.join(import.meta.dirname, "fixtures", "scan-photos");

type GroundTruthCard = {
  name: string;
  corners: [number, number][];
  orientation: "upright" | "flipped";
  whiteTextBox: boolean;
};

const groundTruth = JSON.parse(readFileSync(path.join(FIXTURES, "ground-truth.json"), "utf8")) as {
  photos: Record<string, { cards: GroundTruthCard[] }>;
};

let cv: OpenCv;

describe("orientação de foils nas fotos reais", () => {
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

  it("Kayle nas fotos do iPhone fica ao alto pelo texto das regras", async () => {
    const worker = await createWorker("eng");
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
      tessedit_char_whitelist:
        "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz',-.! ",
    });
    try {
      for (const [file, photo] of Object.entries(groundTruth.photos)) {
        const foils = photo.cards.filter((card) => !card.whiteTextBox);
        if (foils.length === 0) {
          continue;
        }
        const { data, info } = await sharp(path.join(FIXTURES, file))
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        const mat = new cv.Mat(info.height, info.width, cv.CV_8UC4) as Mat;
        mat.data.set(data);
        try {
          for (const card of foils) {
            const width = 744;
            const height = Math.round(width / CARD_ASPECT_RATIO);
            const quad = card.corners.map(([x, y]) => ({ x, y })) as Quad;
            const warped = warpCardImage(cv, mat, quad, width, height);
            const sample = warpCardImage(cv, mat, quad, 100, Math.round(100 / CARD_ASPECT_RATIO));
            assert.equal(
              detectCardOrientation(sample),
              "unknown",
              `${file} ${card.name}: nestas fotos a caixa visual da foil fica por decidir`,
            );
            const jpeg = await sharp(Buffer.from(warped.data), {
              raw: { width: warped.width, height: warped.height, channels: 4 },
            })
              .jpeg({ quality: 92 })
              .toBuffer();
            const asIs = await bestRulesLetters(jpeg, worker);
            const turned = await bestRulesLetters(
              await sharp(jpeg).rotate(180).jpeg({ quality: 92 }).toBuffer(),
              worker,
            );
            const expected = card.orientation === "upright" ? "upright" : "flipped";
            assert.equal(
              chooseOrientationByRulesText(asIs, turned),
              expected,
              `${file} ${card.name} (${asIs} vs ${turned} letras)`,
            );
          }
        } finally {
          mat.delete();
        }
      }
    } finally {
      await worker.terminate();
    }
  });

  it("nenhuma carta das fotos reais é dada ao contrário pelo texto das regras", async () => {
    const worker = await createWorker("eng");
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
      tessedit_char_whitelist:
        "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz',-.! ",
    });
    try {
      for (const [file, photo] of Object.entries(groundTruth.photos)) {
        const { data, info } = await sharp(path.join(FIXTURES, file))
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        const mat = new cv.Mat(info.height, info.width, cv.CV_8UC4) as Mat;
        mat.data.set(data);
        try {
          for (const card of photo.cards) {
            const width = 744;
            const height = Math.round(width / CARD_ASPECT_RATIO);
            const quad = card.corners.map(([x, y]) => ({ x, y })) as Quad;
            const warped = warpCardImage(cv, mat, quad, width, height);
            const jpeg = await sharp(Buffer.from(warped.data), {
              raw: { width: warped.width, height: warped.height, channels: 4 },
            })
              .jpeg({ quality: 92 })
              .toBuffer();
            const asIs = await bestRulesLetters(jpeg, worker);
            const turned = await bestRulesLetters(
              await sharp(jpeg).rotate(180).jpeg({ quality: 92 }).toBuffer(),
              worker,
            );
            const choice = chooseOrientationByRulesText(asIs, turned);
            const wrong = card.orientation === "upright" ? "flipped" : "upright";
            assert.notEqual(
              choice,
              wrong,
              `${file} ${card.name} (${asIs} vs ${turned} letras)`,
            );
          }
        } finally {
          mat.delete();
        }
      }
    } finally {
      await worker.terminate();
    }
  });
});

describe("Sabotage invertida no reteste de 27/12", () => {
  it("a caixa visual diz ao alto, mas o texto das regras manda rodar", async () => {
    const file = path.join(FIXTURES, "sabotage-foto-flipped-2026-12-27.jpg");
    const { data, info } = await sharp(file)
      .resize(100, Math.round(100 / CARD_ASPECT_RATIO), { fit: "fill" })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    assert.equal(
      detectCardOrientation({
        data: new Uint8ClampedArray(data),
        width: info.width,
        height: info.height,
      }),
      "upright",
      "neste recorte a arte foil em baixo passa por caixa branca",
    );

    const worker = await createWorker("eng");
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
      tessedit_char_whitelist:
        "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz',-.! ",
    });
    try {
      const jpeg = await sharp(file).resize(744, 1039, { fit: "fill" }).jpeg({ quality: 92 }).toBuffer();
      const asIs = await bestRulesLetters(jpeg, worker);
      const turned = await bestRulesLetters(
        await sharp(jpeg).rotate(180).jpeg({ quality: 92 }).toBuffer(),
        worker,
      );
      assert.equal(
        chooseOrientationByRulesText(asIs, turned),
        "flipped",
        `Sabotage invertida (${asIs} vs ${turned} letras)`,
      );
    } finally {
      await worker.terminate();
    }
  });
});
