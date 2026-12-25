import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatCollectorLabel,
  parseCollectorNumber,
  riftboundIdSuffix,
  toRiftboundId,
} from "../src/lib/scan/collector-number";
import {
  nameSimilarity,
  normalizeCardName,
  similarityRatio,
  stripVariantSuffix,
} from "../src/lib/scan/fuzzy-name";
import {
  binarizeForText,
  edgeDensity,
  otsuThreshold,
  toGrayscale,
} from "../src/lib/scan/image-preprocess";

describe("parseCollectorNumber", () => {
  const cases: [string, { setCode: string | null; number: string; total: string }][] = [
    ["OGN • 124/298", { setCode: "OGN", number: "124", total: "298" }],
    ["OGN . 124/298", { setCode: "OGN", number: "124", total: "298" }],
    ["OGN 124 / 298", { setCode: "OGN", number: "124", total: "298" }],
    ["0GN - 124/298", { setCode: "OGN", number: "124", total: "298" }],
    ["OGN • 007a/298", { setCode: "OGN", number: "007a", total: "298" }],
    ["SFD • O5O/221", { setCode: "SFD", number: "050", total: "221" }],
    ["SFD 05O/22l", { setCode: "SFD", number: "050", total: "221" }],
    ["124/298", { setCode: null, number: "124", total: "298" }],
    ["~ OGN • 1Z4/Z98 .", { setCode: "OGN", number: "124", total: "298" }],
  ];
  for (const [raw, expected] of cases) {
    it(`parses ${JSON.stringify(raw)}`, () => {
      assert.deepEqual(parseCollectorNumber(raw), expected);
    });
  }

  for (const garbage of ["", "B,J ae (id", "Bh ll", "OGN", "124 298", "Arena Bar"]) {
    it(`rejects ${JSON.stringify(garbage)}`, () => {
      assert.equal(parseCollectorNumber(garbage), null);
    });
  }

  it("builds catalog ids", () => {
    const parsed = parseCollectorNumber("OGN • 007a/298");
    assert.ok(parsed);
    assert.equal(toRiftboundId("OGN", parsed), "ogn-007a-298");
    assert.equal(riftboundIdSuffix(parsed), "-007a-298");
    assert.equal(formatCollectorLabel("ogn-124-298"), "OGN · 124/298");
    assert.equal(formatCollectorLabel("rad-r01"), "RAD-R01");
  });
});

describe("fuzzy name helpers", () => {
  it("normalizes punctuation, accents and case", () => {
    assert.equal(normalizeCardName("Kai'Sa, Daughter of the Void"), "kaisa daughter of the void");
    assert.equal(normalizeCardName("  AZIR\nASCENDANT "), "azir ascendant");
    assert.equal(normalizeCardName("Pokémon"), "pokemon");
  });

  it("strips catalog variant suffixes", () => {
    assert.equal(stripVariantSuffix("Fury Rune (Alternate Art)"), "Fury Rune");
    assert.equal(stripVariantSuffix("Azir, Emperor of the Sands (Overnumbered)"), "Azir, Emperor of the Sands");
    assert.equal(stripVariantSuffix("Arena Bar"), "Arena Bar");
  });

  it("scores identical names as 1 and unrelated ones low", () => {
    assert.equal(similarityRatio("arena bar", "arena bar"), 1);
    assert.ok(similarityRatio("bh ll", "iron ballista") < 0.5);
  });

  it("tolerates OCR noise around the name", () => {
    assert.ok(nameSimilarity("ee arena bar ii", "arena bar") > 0.9);
    assert.ok(nameSimilarity("blazing scorcher", "blazing scorcher") === 1);
  });

  it("only finds long names inside surrounding noise", () => {
    assert.ok(nameSimilarity("champion unit azir shurima bird", "bird") < 0.5);
    assert.equal(nameSimilarity("bird", "bird"), 1);
  });
});

describe("image preprocessing", () => {
  function rgba(values: number[]): { data: Uint8ClampedArray; width: number; height: number } {
    const data = new Uint8ClampedArray(values.length * 4);
    values.forEach((v, i) => {
      data.set([v, v, v, 255], i * 4);
    });
    return { data, width: values.length, height: 1 };
  }

  it("converts RGBA to luminance", () => {
    const data = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255]);
    assert.deepEqual([...toGrayscale({ data, width: 3, height: 1 })], [76, 150, 29]);
  });

  it("finds the Otsu threshold between two populations", () => {
    const gray = new Uint8Array([...Array(50).fill(40), ...Array(50).fill(200)]);
    const t = otsuThreshold(gray);
    assert.ok(t >= 40 && t < 200);
  });

  it("turns light text on a dark banner into black text on white", () => {
    // 80 % fundo escuro (banner), 20 % texto claro.
    const values = [...Array(80).fill(60), ...Array(20).fill(240)];
    const out = binarizeForText(toGrayscale(rgba(values)));
    assert.equal(out[0], 255, "background must become white");
    assert.equal(out[99], 0, "text must become black");
  });

  it("keeps dark text on a light background as black on white", () => {
    const values = [...Array(80).fill(230), ...Array(20).fill(20)];
    const out = binarizeForText(toGrayscale(rgba(values)));
    assert.equal(out[0], 255);
    assert.equal(out[99], 0);
  });

  it("measures edge density: flat table ≈ 0, card-like detail high", () => {
    const w = 40;
    const h = 40;
    const flat = new Uint8Array(w * h).fill(120);
    assert.equal(edgeDensity(flat, w, h), 0);
    const checker = new Uint8Array(w * h).map((_, i) => ((i % w) + Math.floor(i / w)) % 4 < 2 ? 20 : 230);
    assert.ok(edgeDensity(checker, w, h) > 0.3);
  });
});
