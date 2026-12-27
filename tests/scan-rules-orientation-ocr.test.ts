import assert from "node:assert/strict";
import { describe, it } from "node:test";
import sharp from "sharp";
import { createWorker, PSM } from "tesseract.js";
import { countLetters } from "../src/lib/scan/fuzzy-name";
import { binarizeForText, toWhiteness } from "../src/lib/scan/image-preprocess";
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

async function rulesLetters(card: Buffer, worker: Awaited<ReturnType<typeof createWorker>>): Promise<number> {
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
  const binary = binarizeForText(toWhiteness(pixels));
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
