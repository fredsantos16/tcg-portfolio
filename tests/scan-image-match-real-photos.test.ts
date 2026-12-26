import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { before, describe, it } from "node:test";
import sharp from "sharp";
import { queryArtFingerprints } from "../src/lib/scan/art-fingerprint-server";
import { detectCardQuads, TABLE_PHOTO_DETECTION, warpCardImage } from "../src/lib/scan/card-detection";
import {
  buildCatalogIndex,
  type CardMatch,
  type CatalogCard,
  type CatalogIndex,
  resolveScanMatch,
} from "../src/lib/scan/card-match";
import { detectCardOrientation, rotateRgba180 } from "../src/lib/scan/card-orientation";
import { type Quad, pointInQuad, quadCentroid } from "../src/lib/scan/card-quad";
import { stripVariantSuffix } from "../src/lib/scan/fuzzy-name";
import { CARD_ASPECT_RATIO } from "../src/lib/scan/grid-layout";
import type { OpenCv } from "../src/lib/scan/opencv-loader";

/**
 * Reconhecimento pela arte com as fotos reais de iPhone, contra o catálogo
 * inteiro (≈1 800 impressões, `fixtures/scan-catalog-art.json`). Segue o
 * caminho de produção: deteção → recorte endireitado (JPEG ≥ 744 px, como o
 * browser envia) → assinaturas no servidor → `resolveScanMatch` sem OCR.
 */

const FIXTURES = path.join(import.meta.dirname, "fixtures");
const PHOTOS = path.join(FIXTURES, "scan-photos");
/** Largura mínima do recorte enviado pelo browser (`card-extraction.ts`). */
const UPLOAD_WIDTH = 744;
const UPLOAD_JPEG_QUALITY = 90;
/** Das cartas inteiras nas fotos, quantas têm de ser aceites sem confirmação. */
const MIN_ACCEPTED_SHARE = 0.9;

type GroundTruthCard = { name: string; corners: [number, number][]; knownIssue?: string };

const groundTruth = JSON.parse(readFileSync(path.join(PHOTOS, "ground-truth.json"), "utf8")) as {
  photos: Record<string, { cards: GroundTruthCard[] }>;
};

let cv: OpenCv;
let index: CatalogIndex;

before(async () => {
  const require = createRequire(import.meta.url);
  const mod = require("@techstark/opencv-js") as OpenCv & { onRuntimeInitialized?: () => void };
  if (typeof mod.Mat !== "function") {
    await new Promise<void>((resolve) => {
      mod.onRuntimeInitialized = () => resolve();
    });
  }
  cv = mod;

  const catalog = JSON.parse(readFileSync(path.join(FIXTURES, "scan-catalog-art.json"), "utf8")) as {
    cards: [string, string, string, string][];
  };
  index = buildCatalogIndex(
    catalog.cards.map(
      ([riftboundId, name, setCode, artFingerprint], i): CatalogCard => ({
        id: `${riftboundId}#${i}`,
        name,
        riftboundId,
        setCode,
        imgUrl: null,
        artFingerprint,
      }),
    ),
  );
});

type Outcome = { photo: string; expected: string; match: CardMatch; partial: boolean };

async function recognizePhoto(file: string): Promise<Outcome[]> {
  const { data, info } = await sharp(path.join(PHOTOS, file))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const src = new cv.Mat(info.height, info.width, cv.CV_8UC4);
  src.data.set(data);
  const truth = groundTruth.photos[file].cards;
  const outcomes: Outcome[] = [];
  try {
    for (const quad of detectCardQuads(cv, src, TABLE_PHOTO_DETECTION)) {
      const card = truth.find((t) =>
        pointInQuad(quadCentroid(quad), t.corners.map(([x, y]) => ({ x, y })) as Quad),
      );
      assert.ok(card, `${file}: caixa fora de qualquer carta`);
      let image = warpCardImage(cv, src, quad, UPLOAD_WIDTH, Math.round(UPLOAD_WIDTH / CARD_ASPECT_RATIO));
      if (detectCardOrientation(image) === "flipped") {
        image = rotateRgba180(image);
      }
      const jpeg = await sharp(Buffer.from(image.data.buffer), {
        raw: { width: image.width, height: image.height, channels: 4 },
      })
        .jpeg({ quality: UPLOAD_JPEG_QUALITY })
        .toBuffer();
      const match = resolveScanMatch(index, { ocr: null, art: await queryArtFingerprints(jpeg) });
      outcomes.push({ photo: file, expected: card.name, match, partial: Boolean(card.knownIssue) });
    }
  } finally {
    src.delete();
  }
  return outcomes;
}

const baseName = (name: string) => stripVariantSuffix(name);

describe("scan: reconhecimento pela arte (fotos reais, catálogo inteiro)", () => {
  const outcomes: Outcome[] = [];

  before(async () => {
    for (const file of Object.keys(groundTruth.photos)) {
      outcomes.push(...(await recognizePhoto(file)));
    }
  });

  it("a carta certa é sempre a primeira sugestão", () => {
    const wrong = outcomes
      .filter((o) => !o.partial && baseName(o.match.card?.name ?? "") !== o.expected)
      .map((o) => `${o.photo}: ${o.expected} → ${o.match.card?.name ?? "nada"} (${o.match.kind})`);
    assert.deepEqual(wrong, []);
  });

  it("nunca aceita sozinha uma carta errada", () => {
    const wrongAccepted = outcomes
      .filter((o) => o.match.kind === "image" && baseName(o.match.card?.name ?? "") !== o.expected)
      .map((o) => `${o.photo}: ${o.expected} → ${o.match.card?.name}`);
    assert.deepEqual(wrongAccepted, []);
  });

  it("aceita sem confirmação a grande maioria das cartas inteiras", () => {
    const full = outcomes.filter((o) => !o.partial);
    const accepted = full.filter((o) => o.match.kind === "image").length;
    assert.ok(
      accepted / full.length >= MIN_ACCEPTED_SHARE,
      `${accepted}/${full.length} aceites: ${full
        .filter((o) => o.match.kind !== "image")
        .map((o) => `${o.expected} (${o.match.kind} ${o.match.confidence})`)
        .join(", ")}`,
    );
  });

  it("quando há dúvida, a carta certa está entre as sugestões", () => {
    for (const o of outcomes.filter((x) => x.match.kind === "uncertain")) {
      const names = [o.match.card, ...o.match.alternatives.map((a) => a.card)].map((c) => baseName(c?.name ?? ""));
      assert.ok(o.partial || names.includes(o.expected), `${o.photo}: ${o.expected} ∉ ${names.join(", ")}`);
    }
  });
});
