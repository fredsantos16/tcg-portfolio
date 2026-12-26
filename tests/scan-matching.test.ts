import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildCatalogIndex,
  type CatalogCard,
  matchByName,
  NAME_ACCEPT_THRESHOLD,
  NAME_SUGGEST_THRESHOLD,
  resolveCardMatch,
  resolveNameCandidates,
  type ScanOcrReading,
} from "../src/lib/scan/card-match";

function card(riftboundId: string, name: string): CatalogCard {
  return {
    id: `id-${riftboundId}`,
    name,
    riftboundId,
    setCode: riftboundId.split("-")[0].toUpperCase(),
    imgUrl: `https://img.example/${riftboundId}.png`,
  };
}

// Extracto com a forma real do catálogo RiftHunt (nomes, ids e variantes).
const CATALOG = buildCatalogIndex([
  card("ogn-001-298", "Blazing Scorcher"),
  card("ogn-002-298", "Brazen Buccaneer"),
  card("ogn-007-298", "Fury Rune"),
  card("ogn-007a-298", "Fury Rune (Alternate Art)"),
  card("ogn-121-298", "Iron Ballista"),
  card("ogn-124-298", "Arena Bar"),
  card("ogn-200-298", "Falling Star"),
  card("ogn-201-298", "Wind Wall"),
  card("opp-124-298", "Promo Paladin"),
  card("sfd-050-221", "Azir, Ascendant"),
  card("sfd-050a-221", "Azir, Ascendant (Alternate Art)"),
  card("sfd-177-221", "Azir, Sovereign"),
  card("ogs-010-024", "Arena Bar"),
  card("unl-t02", "Bird"),
  card("sfd-204-221", "On the Hunt"),
]);

const read = ({
  nameText,
  numberText,
  looksEmpty = false,
}: {
  nameText?: string;
  numberText?: string;
  looksEmpty?: boolean;
}): ScanOcrReading => ({
  nameTexts: nameText ? [nameText] : [],
  numberTexts: numberText ? [numberText] : [],
  looksEmpty,
});

describe("resolveCardMatch — collector number first", () => {
  it("identifies the exact printing from set + number", () => {
    const m = resolveCardMatch(CATALOG, read({ numberText: "OGN • 124/298" }));
    assert.equal(m.kind, "number");
    assert.equal(m.card?.riftboundId, "ogn-124-298");
    assert.ok(m.confidence >= 0.95);
  });

  it("identifies alternate arts by their suffix", () => {
    const m = resolveCardMatch(CATALOG, read({ numberText: "OGN • 007a/298" }));
    assert.equal(m.kind, "number");
    assert.equal(m.card?.riftboundId, "ogn-007a-298");
  });

  it("uses number/total alone when the set code is unreadable and unique", () => {
    const m = resolveCardMatch(CATALOG, read({ numberText: "xx 050/221" }));
    assert.equal(m.kind, "number");
    assert.equal(m.card?.riftboundId, "sfd-050-221");
  });

  it("disambiguates shared numbers across sets with the name", () => {
    const m = resolveCardMatch(
      CATALOG,
      read({ numberText: "?? 124/298", nameText: "Arena Bar" }),
    );
    assert.equal(m.kind, "number");
    assert.equal(m.card?.riftboundId, "ogn-124-298");
  });

  it("is confirmed (higher confidence) when the name agrees", () => {
    const m = resolveCardMatch(
      CATALOG,
      read({ numberText: "OGN • 124/298", nameText: "Arena Bar" }),
    );
    assert.equal(m.kind, "number");
    assert.equal(m.confidence, 0.99);
  });

  it("prefers a clearly read name when it contradicts a misread number", () => {
    // 121 lido em vez de 124, mas o nome é claro.
    const m = resolveCardMatch(
      CATALOG,
      read({ numberText: "OGN • 121/298", nameText: "Arena Bar" }),
    );
    assert.equal(m.kind, "name");
    assert.equal(m.card?.name, "Arena Bar");
    assert.equal(m.card?.riftboundId, "ogn-124-298", "keeps the set implied by the total");
  });

  it("does not treat a cell as empty when a number was read", () => {
    const m = resolveCardMatch(CATALOG, read({ numberText: "OGN 001/298", looksEmpty: true }));
    assert.equal(m.kind, "number");
  });
});

describe("resolveCardMatch — fuzzy name with thresholds", () => {
  it("accepts an exact name and reports other printings", () => {
    const m = resolveCardMatch(CATALOG, read({ nameText: "Arena Bar" }));
    assert.equal(m.kind, "name");
    assert.equal(m.confidence, 1);
    assert.equal(m.otherPrintings, 1);
    assert.equal(m.card?.riftboundId, "ogn-124-298");
  });

  it("prefers the base printing over alternate arts", () => {
    const m = resolveCardMatch(CATALOG, read({ nameText: "Fury Rune" }));
    assert.equal(m.card?.riftboundId, "ogn-007-298");
  });

  it("accepts small OCR errors above the accept threshold", () => {
    const m = resolveCardMatch(CATALOG, read({ nameText: "Blazinq Scorcher" }));
    assert.equal(m.kind, "name");
    assert.ok(m.confidence >= NAME_ACCEPT_THRESHOLD);
    assert.equal(m.card?.name, "Blazing Scorcher");
  });

  it("matches champion banners read on two lines", () => {
    const m = resolveCardMatch(CATALOG, read({ nameText: "Azir ASCENDANT" }));
    assert.equal(m.kind, "name");
    assert.equal(m.card?.riftboundId, "sfd-050-221");
  });

  it("marks mid-similarity reads as uncertain (user confirms)", () => {
    const m = resolveCardMatch(CATALOG, read({ nameText: "Arenn Bxr" }));
    assert.equal(m.kind, "uncertain");
    assert.ok(m.confidence >= NAME_SUGGEST_THRESHOLD && m.confidence < NAME_ACCEPT_THRESHOLD);
    assert.equal(m.card?.name, "Arena Bar");
  });

  it("never turns OCR garbage into a suggestion", () => {
    for (const garbage of ["B,J ae (id", "Bh ll", "ll", "= ae", "~ ‘ . ,", "Wwm iii"]) {
      const m = resolveCardMatch(CATALOG, read({ nameText: garbage, numberText: garbage }));
      assert.equal(m.kind, "none", `garbage ${JSON.stringify(garbage)} → ${m.kind}`);
      assert.equal(m.card, null);
    }
  });

  it("does not match short card names found inside the type line", () => {
    const m = resolveCardMatch(
      CATALOG,
      read({ nameText: "v covey oT AZIR SNURIWA l BIRD A Nod jr - dW IN" }),
    );
    assert.notEqual(m.card?.name, "Bird");
    assert.notEqual(m.kind, "name");
  });

  it("still matches a short name when it is the whole read", () => {
    const m = resolveCardMatch(CATALOG, read({ nameText: "Bird" }));
    assert.equal(m.kind, "name");
    assert.equal(m.card?.name, "Bird");
  });

  it("reports empty cells only when nothing was read", () => {
    assert.equal(resolveCardMatch(CATALOG, read({ looksEmpty: true })).kind, "empty");
    assert.equal(
      resolveCardMatch(CATALOG, read({ looksEmpty: true, nameText: "Bh ll" })).kind,
      "empty",
    );
    assert.equal(resolveCardMatch(CATALOG, read({ looksEmpty: false })).kind, "none");
  });

  it("picks the closest of several similar names without flagging it ambiguous", () => {
    const r = matchByName(CATALOG, "Azir Sovereignt");
    assert.ok(r);
    assert.equal(r.entry.cards[0].name, "Azir, Sovereign");
    assert.equal(r.ambiguous, false);
  });
});

describe("resolveCardMatch — several OCR attempts", () => {
  it("uses whichever preprocessing attempt reads best", () => {
    const m = resolveCardMatch(CATALOG, {
      nameTexts: ["pr -", "Arena Bar Cee"],
      numberTexts: ["OGN * 12298", "OGN • 124/298"],
      looksEmpty: false,
    });
    assert.equal(m.kind, "number");
    assert.equal(m.card?.riftboundId, "ogn-124-298");
    assert.equal(m.confidence, 0.99);
  });
});

describe("resolveNameCandidates (vision)", () => {
  it("applies the same thresholds to vision names", () => {
    assert.equal(resolveNameCandidates(CATALOG, ["Wind Wall"]).kind, "name");
    assert.equal(resolveNameCandidates(CATALOG, ["Totally Unknown Card"]).kind, "none");
  });
});

describe("buildCatalogIndex — main set over promo reprints", () => {
  const index = buildCatalogIndex([
    card("opp-083-167", "Stalwart Goatherd"),
    card("rad-083-167", "Stalwart Goatherd"),
    card("rad-084-167", "Other Rad Card"),
    card("rad-085-167", "Third Rad Card"),
  ]);

  it("knows which set owns each printed total", () => {
    assert.equal(index.homeSetByTotal.get("167"), "rad");
  });

  it("a name match suggests the original set, not the promo", () => {
    const m = resolveCardMatch(index, read({ nameText: "Stalwart Goatherd" }));
    assert.equal(m.card?.riftboundId, "rad-083-167");
  });

  it("a number without a readable set code also prefers the original set", () => {
    const m = resolveCardMatch(index, read({ numberText: "083/167", nameText: "Stalwart Goatherd" }));
    assert.equal(m.card?.riftboundId, "rad-083-167");
  });

  it("a readable promo set code still picks the promo", () => {
    const m = resolveCardMatch(index, read({ numberText: "OPP • 083/167" }));
    assert.equal(m.card?.riftboundId, "opp-083-167");
  });
});

describe("resolveCardMatch — variants that share a collector number", () => {
  // No catálogo real, as versões «(Metal)» reutilizam o id da carta normal.
  const metalFirst = buildCatalogIndex([
    { ...card("opp-269-298", "Sett, The Boss (Metal)"), id: "id-metal" },
    { ...card("opp-269-298", "Sett, The Boss"), id: "id-normal" },
  ]);

  it("a read number points to the regular printing", () => {
    const m = resolveCardMatch(metalFirst, read({ numberText: "OPP • 269/298" }));
    assert.equal(m.kind, "number");
    assert.equal(m.card?.id, "id-normal");
  });
});
