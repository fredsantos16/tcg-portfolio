import assert from "node:assert/strict";
import { describe, it } from "node:test";
import sharp from "sharp";
import {
  BATTLEFIELD_ROTATION_DEG,
  isBattlefieldCardType,
  isLandscapeImageSize,
  shouldRotateCardArt,
} from "../src/lib/card-art";
import {
  ART_FINGERPRINT_VERSION,
  bestArtDistance,
  computeArtFingerprint,
} from "../src/lib/scan/art-fingerprint";
import {
  decodeCardImage,
  queryArtFingerprints,
  referenceArtFingerprint,
} from "../src/lib/scan/art-fingerprint-server";

async function solidPng(width: number, height: number, rgb: [number, number, number]): Promise<Buffer> {
  return sharp({
    create: { width, height, channels: 3, background: { r: rgb[0], g: rgb[1], b: rgb[2] } },
  })
    .png()
    .toBuffer();
}

/** Landscape com a metade esquerda vermelha: esmagar ≠ rodar. */
async function markedLandscape(): Promise<Buffer> {
  const width = 120;
  const height = 80;
  const data = Buffer.alloc(width * height * 3, 40);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width / 2; x++) {
      const i = (y * width + x) * 3;
      data[i] = 220;
      data[i + 1] = 20;
      data[i + 2] = 20;
    }
  }
  return sharp(data, { raw: { width, height, channels: 3 } }).png().toBuffer();
}

describe("battlefield detection", () => {
  it("reconhece o tipo Battlefield do catálogo", () => {
    assert.equal(isBattlefieldCardType("Battlefield"), true);
    assert.equal(isBattlefieldCardType("battlefield"), true);
    assert.equal(isBattlefieldCardType("Unit"), false);
    assert.equal(isBattlefieldCardType(null), false);
  });

  it("trata uma imagem landscape como battlefield e deixa o portrait quieto", () => {
    assert.equal(isLandscapeImageSize(1038, 744), true);
    assert.equal(isLandscapeImageSize(744, 1039), false);
    assert.equal(shouldRotateCardArt({ width: 1038, height: 744 }), true);
    assert.equal(shouldRotateCardArt({ cardType: "Battlefield" }), true);
    assert.equal(shouldRotateCardArt({ cardType: "Battlefield", width: 744, height: 1039 }), false);
    assert.equal(shouldRotateCardArt({ cardType: "Unit", width: 744, height: 1039 }), false);
    assert.equal(shouldRotateCardArt({ width: 744, height: 1039 }), false);
    assert.equal(shouldRotateCardArt({ cardType: "Unit" }), false);
  });

  it("escolhe 90° no sentido dos ponteiros do relógio", () => {
    assert.equal(BATTLEFIELD_ROTATION_DEG, 90);
  });
});

describe("fingerprint decode orientation", () => {
  it("roda um landscape 90° antes do resize 372×519", async () => {
    const landscape = await markedLandscape();
    const decoded = await decodeCardImage(landscape);
    assert.equal(decoded.width, 372);
    assert.equal(decoded.height, 519);

    const expected = await sharp(landscape)
      .rotate(90)
      .resize(372, 519, { fit: "fill" })
      .ensureAlpha()
      .raw()
      .toBuffer();
    assert.equal(decoded.data.length, expected.length);
    let mismatch = 0;
    for (let i = 0; i < expected.length; i++) {
      mismatch += Math.abs(decoded.data[i]! - expected[i]!);
    }
    assert.ok(mismatch / expected.length < 1, `decode divergiu da rotação+resize (${mismatch})`);

    const squashed = await sharp(landscape)
      .resize(372, 519, { fit: "fill" })
      .ensureAlpha()
      .raw()
      .toBuffer();
    let squashDiff = 0;
    for (let i = 0; i < expected.length; i++) {
      squashDiff += Math.abs(decoded.data[i]! - squashed[i]!);
    }
    assert.ok(squashDiff / expected.length > 5, "o landscape não deve ser só esmagado");
  });

  it("não roda cartas portrait e mantém o tamanho de trabalho", async () => {
    const portrait = await solidPng(74, 104, [20, 80, 90]);
    const decoded = await decodeCardImage(portrait);
    assert.equal(decoded.width, 372);
    assert.equal(decoded.height, 519);
    const expected = await sharp(portrait)
      .resize(372, 519, { fit: "fill" })
      .ensureAlpha()
      .raw()
      .toBuffer();
    let mismatch = 0;
    for (let i = 0; i < expected.length; i++) {
      mismatch += Math.abs(decoded.data[i]! - expected[i]!);
    }
    assert.ok(mismatch / expected.length < 1, "portrait não deve ser rodado");
  });

  it("a assinatura de um battlefield landscape coincide com a foto ao alto", async () => {
    const landscape = await markedLandscape();
    const heldVertical = await sharp(landscape).rotate(90).png().toBuffer();
    const heldOtherWay = await sharp(landscape).rotate(270).png().toBuffer();
    const reference = await referenceArtFingerprint(landscape);
    const uprightQueries = await queryArtFingerprints(heldVertical);
    const otherQueries = await queryArtFingerprints(heldOtherWay);
    assert.ok(bestArtDistance(uprightQueries, reference) < 8);
    assert.ok(bestArtDistance(otherQueries, reference) < 8);
    assert.equal(ART_FINGERPRINT_VERSION, "v2");
    const portraitRef = computeArtFingerprint(await decodeCardImage(await solidPng(74, 104, [10, 20, 30])));
    assert.ok(portraitRef.hash.length === 2);
  });
});
