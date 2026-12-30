import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ART_FINGERPRINT_VERSION,
  type ArtFingerprint,
  artFingerprintDistance,
  artQueryWindows,
  bestArtDistance,
  computeArtFingerprint,
  computeArtQueryFingerprints,
  parseArtFingerprint,
  serializeArtFingerprint,
} from "../src/lib/scan/art-fingerprint";
import { ART_ACCEPT_DISTANCE, ART_SUGGEST_DISTANCE, MAX_SUGGESTIONS } from "../src/lib/scan/art-match";
import {
  buildCatalogIndex,
  type CardMatch,
  type CatalogCard,
  resolveCardMatch,
  resolveScanMatch,
  type ScanOcrReading,
} from "../src/lib/scan/card-match";
import { rotateRgba180 } from "../src/lib/scan/card-orientation";
import type { RgbaPixels } from "../src/lib/scan/image-preprocess";

/**
 * Assinatura feita à mão: `bits` bits do hash ligados (a partir de `offset`) e
 * cor neutra. Contra a pergunta `QUERY` (tudo a zero) a distância é `bits`.
 */
function fingerprint(bits: number, offset = 0): string {
  const hash = new Uint32Array(2);
  for (let i = 0; i < bits; i++) {
    const bit = (offset + i) % 64;
    hash[bit >> 5] |= 1 << (bit & 31);
  }
  return serializeArtFingerprint({ hash, colour: new Float32Array(48) });
}

const QUERY: ArtFingerprint[] = [parseArtFingerprint(fingerprint(0)) as ArtFingerprint];

function card(riftboundId: string, name: string, artBits: number | null): CatalogCard {
  return {
    id: `id-${riftboundId}`,
    name,
    riftboundId,
    setCode: riftboundId.split("-")[0].toUpperCase(),
    imgUrl: null,
    artFingerprint: artBits === null ? null : fingerprint(artBits, riftboundId.length * 7),
  };
}

const read = (texts: { name?: string; number?: string; looksEmpty?: boolean }): ScanOcrReading => ({
  nameTexts: texts.name ? [texts.name] : [],
  numberTexts: texts.number ? [texts.number] : [],
  looksEmpty: texts.looksEmpty ?? false,
});

const names = (match: CardMatch) =>
  [match.card, ...match.alternatives.map((a) => a.card)].map((c) => c?.name);

/** Imagem de teste com blocos de cor pseudo-aleatórios (determinística). */
function syntheticCard(seed: number): RgbaPixels {
  const width = 186;
  const height = 260;
  const data = new Uint8ClampedArray(width * height * 4);
  let state = seed;
  const random = () => {
    state = (state * 1103515245 + 12345) & 0x7fffffff;
    return state / 0x7fffffff;
  };
  const blocks = Array.from({ length: 64 }, () => [random() * 255, random() * 255, random() * 255]);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b] = blocks[Math.floor((y / height) * 8) * 8 + Math.floor((x / width) * 8)];
      const i = (y * width + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;
    }
  }
  return { data, width, height };
}

describe("art-fingerprint", () => {
  it("serializa e lê a mesma assinatura", () => {
    const original = computeArtFingerprint(syntheticCard(1));
    const text = serializeArtFingerprint(original);
    assert.match(text, new RegExp(`^${ART_FINGERPRINT_VERSION}\\.[0-9a-f]{16}\\.[0-9a-f]{96}$`));
    const parsed = parseArtFingerprint(text);
    assert.ok(parsed);
    assert.ok(artFingerprintDistance(original, parsed) < 0.2);
  });

  it("ignora assinaturas de outra versão ou mal formadas", () => {
    const text = serializeArtFingerprint(computeArtFingerprint(syntheticCard(1)));
    assert.equal(parseArtFingerprint(text.replace(new RegExp(`^${ART_FINGERPRINT_VERSION}\\.`), "v0.")), null);
    assert.equal(parseArtFingerprint("v1.zz"), null);
    assert.equal(parseArtFingerprint("v2.zz"), null);
    assert.equal(parseArtFingerprint(null), null);
  });

  it("separa artes diferentes e reconhece a mesma carta virada", () => {
    const reference = computeArtFingerprint(syntheticCard(1));
    const other = computeArtFingerprint(syntheticCard(2));
    const queries = computeArtQueryFingerprints(rotateRgba180(syntheticCard(1)));
    assert.equal(queries.length, artQueryWindows().length * 2);
    assert.equal(bestArtDistance(queries, reference), 0);
    assert.ok(bestArtDistance(queries, other) > ART_SUGGEST_DISTANCE);
  });
});

describe("resolveScanMatch — só a arte", () => {
  it("aceita a carta com arte claramente mais parecida", () => {
    const index = buildCatalogIndex([
      card("ogn-124-298", "Arena Bar", 6),
      card("ogn-125-298", "Stacked Deck", 15),
      card("ogn-126-298", "Wind Wall", 40),
    ]);
    const match = resolveScanMatch(index, { ocr: null, art: QUERY });
    assert.equal(match.kind, "image");
    assert.equal(match.basis, "image");
    assert.equal(match.card?.riftboundId, "ogn-124-298");
    assert.ok(match.confidence >= 0.85);
    assert.deepEqual(names(match), ["Arena Bar", "Stacked Deck"]);
  });

  it(`sem folga suficiente propõe até ${MAX_SUGGESTIONS} cartas`, () => {
    const index = buildCatalogIndex([
      card("ogn-124-298", "Arena Bar", 10),
      card("ogn-125-298", "Stacked Deck", 12),
      card("ogn-126-298", "Wind Wall", 14),
      card("ogn-127-298", "Falling Star", 21),
      card("ogn-128-298", "Iron Ballista", 30),
    ]);
    const match = resolveScanMatch(index, { ocr: null, art: QUERY });
    assert.equal(match.kind, "uncertain");
    assert.deepEqual(names(match), ["Arena Bar", "Stacked Deck", "Wind Wall"]);
  });

  it("sem nada parecido não sugere nada", () => {
    const index = buildCatalogIndex([card("ogn-124-298", "Arena Bar", ART_SUGGEST_DISTANCE + 4)]);
    assert.equal(resolveScanMatch(index, { ocr: null, art: QUERY }).kind, "none");
    assert.equal(
      resolveScanMatch(index, { ocr: read({ looksEmpty: true }), art: QUERY }).kind,
      "empty",
    );
  });

  it("entre reimpressões com a mesma arte escolhe o set original", () => {
    const index = buildCatalogIndex([
      card("ven-134-166", "Kayle, Justified", 8),
      card("opp-134-166", "Kayle, Justified", 8),
      card("ven-083-166", "Rampage", 40),
      card("ven-001-166", "Lecturing Yordle", 40),
    ]);
    const match = resolveScanMatch(index, { ocr: null, art: QUERY });
    assert.equal(match.kind, "image");
    assert.equal(match.card?.riftboundId, "ven-134-166");
    assert.equal(match.otherPrintings, 1);
  });

  it("distingue a arte alternativa da base", () => {
    const index = buildCatalogIndex([
      card("ogn-224-298", "Salvage", 20),
      card("ogn-224a-298", "Salvage (Alternate Art)", 5),
      card("ogn-124-298", "Arena Bar", 25),
    ]);
    const match = resolveScanMatch(index, { ocr: null, art: QUERY });
    assert.equal(match.kind, "image");
    assert.equal(match.card?.riftboundId, "ogn-224a-298");
    assert.equal(match.otherPrintings, 0);
  });
});

describe("resolveScanMatch — arte e OCR juntos", () => {
  const index = buildCatalogIndex([
    card("ogn-224-298", "Salvage", 20),
    card("ogn-224a-298", "Salvage (Alternate Art)", 5),
    card("ogn-124-298", "Arena Bar", 25),
    card("ogn-126-298", "Wind Wall", 40),
  ]);

  it("o nome lido diz a carta e a arte escolhe a impressão", () => {
    const match = resolveScanMatch(index, { ocr: read({ name: "Salvage" }), art: QUERY });
    assert.equal(match.kind, "name");
    assert.equal(match.card?.riftboundId, "ogn-224a-298");
  });

  it("o número lido manda quando a arte concorda com o nome", () => {
    const match = resolveScanMatch(index, { ocr: read({ number: "OGN • 224/298" }), art: QUERY });
    assert.equal(match.kind, "number");
    assert.equal(match.card?.riftboundId, "ogn-224-298");
  });

  it("número sem nome a contradizer uma arte clara → o utilizador escolhe", () => {
    const match = resolveScanMatch(index, { ocr: read({ number: "OGN • 126/298" }), art: QUERY });
    assert.equal(match.kind, "uncertain");
    assert.deepEqual(new Set(names(match)), new Set(["Wind Wall", "Salvage (Alternate Art)"]));
  });

  it("número e nome lidos de acordo prevalecem sobre a arte", () => {
    const match = resolveScanMatch(index, {
      ocr: read({ number: "OGN • 126/298", name: "Wind Wall" }),
      art: QUERY,
    });
    assert.equal(match.kind, "number");
    assert.equal(match.card?.name, "Wind Wall");
    assert.equal(match.alternatives[0]?.card.name, "Salvage (Alternate Art)");
  });

  it("arte perto do limiar confirmada por um nome lido com dúvidas", () => {
    const close = buildCatalogIndex([
      card("ogn-224-298", "Salvage", ART_ACCEPT_DISTANCE - 2),
      card("ogn-124-298", "Arena Bar", ART_ACCEPT_DISTANCE),
    ]);
    assert.equal(resolveScanMatch(close, { ocr: null, art: QUERY }).kind, "uncertain");
    const match = resolveScanMatch(close, { ocr: read({ name: "Sxlvoge" }), art: QUERY });
    assert.equal(match.kind, "image");
    assert.equal(match.card?.name, "Salvage");
  });

  it("sem assinaturas no catálogo fica igual ao OCR", () => {
    const plain = buildCatalogIndex([
      card("ogn-224-298", "Salvage", null),
      card("ogn-124-298", "Arena Bar", null),
    ]);
    const ocr = read({ name: "Salvage" });
    assert.deepEqual(resolveScanMatch(plain, { ocr, art: QUERY }), resolveCardMatch(plain, ocr));
  });
});
