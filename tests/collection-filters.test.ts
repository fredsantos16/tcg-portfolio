import assert from "node:assert/strict";
import { test } from "node:test";
import {
  clampCollectionAddQuantity,
  collectionActiveFilterChips,
  collectionSearchClearVisible,
  collectionSetFilterLabel,
  collectionSetOptions,
  compareRiftboundIds,
  filterCollectionHoldings,
  matchesCollectionSearch,
  matchesCollectionTypeFilter,
  nextQuantityAfterCollectionAdd,
  sortCollectionGroups,
  sortGroupsByCollectorNumber,
} from "../src/lib/collection-filters";
import {
  groupCollectionRows,
  type CollectionHolding,
} from "../src/lib/collection-groups";

function holding(
  partial: Partial<CollectionHolding> &
    Pick<CollectionHolding, "printingId" | "finish" | "quantity">,
): CollectionHolding {
  return {
    oracleId: partial.oracleId ?? partial.printingId,
    game: partial.game ?? "riftbound",
    name: partial.name ?? "Repulse",
    setCode: partial.setCode ?? "OGN",
    setName: partial.setName ?? "Origins",
    imgUrl: null,
    cardType: partial.cardType ?? "Spell",
    collectorNumber: partial.collectorNumber ?? 12,
    riftboundId: partial.riftboundId ?? "ogn-012-298",
    rarity: partial.rarity ?? "Common",
    eurTrend: partial.eurTrend ?? 1,
    availableFinishes: partial.availableFinishes ?? ["normal"],
    ...partial,
  };
}

test("a pesquisa da coleção encontra nome, set e código", () => {
  const card = holding({
    printingId: "ahri",
    finish: "normal",
    quantity: 1,
    name: "Ahri, Nine-Tailed Fox",
    setCode: "OGN",
    setName: "Origins",
    collectorNumber: 7,
    riftboundId: "ogn-007a-298",
  });

  assert.equal(matchesCollectionSearch(card, "ahri"), true);
  assert.equal(matchesCollectionSearch(card, "origins"), true);
  assert.equal(matchesCollectionSearch(card, "ogn"), true);
  assert.equal(matchesCollectionSearch(card, "007a"), true);
  assert.equal(matchesCollectionSearch(card, "jinx"), false);
  assert.equal(matchesCollectionSearch(card, "  "), true);
});

test("os filtros de tipo usam cardType, sufixo do nome e raridade Promo", () => {
  const legend = holding({
    printingId: "legend",
    finish: "foil",
    quantity: 1,
    name: "Ahri, Nine-Tailed Fox",
    cardType: "Legend",
  });
  const unit = holding({
    printingId: "unit",
    finish: "normal",
    quantity: 1,
    name: "Stalwart Poro",
    cardType: "Unit",
  });
  const alt = holding({
    printingId: "alt",
    finish: "normal",
    quantity: 1,
    name: "Ahri, Nine-Tailed Fox (Alternate Art)",
    cardType: "Legend",
  });
  const over = holding({
    printingId: "over",
    finish: "normal",
    quantity: 1,
    name: "Yasuo (Overnumbered)",
    cardType: "Unit",
  });
  const heartsteelOver = holding({
    printingId: "hs-over",
    finish: "normal",
    quantity: 1,
    name: "Ezreal (Heartsteel Overnumbered)",
    cardType: "Unit",
  });
  const signature = holding({
    printingId: "sig",
    finish: "foil",
    quantity: 1,
    name: "Ahri, Nine-Tailed Fox (Signature)",
    cardType: "Legend",
  });
  const heartsteelSig = holding({
    printingId: "hs-sig",
    finish: "foil",
    quantity: 1,
    name: "Ezreal (Heartsteel Signature)",
    cardType: "Unit",
  });
  const metal = holding({
    printingId: "metal",
    finish: "foil",
    quantity: 1,
    name: "Ahri, Nine-Tailed Fox (Metal)",
    cardType: "Legend",
  });
  const promo = holding({
    printingId: "promo",
    finish: "normal",
    quantity: 1,
    name: "Annie (Champion)",
    cardType: "Unit",
    setCode: "OPP",
    setName: "Organized Play Promos",
    rarity: "Promo",
  });
  const showcase = holding({
    printingId: "showcase",
    finish: "foil",
    quantity: 1,
    name: "Ahri, Nine-Tailed Fox (Alternate Art)",
    cardType: "Legend",
    rarity: "Showcase",
  });

  assert.equal(matchesCollectionTypeFilter(legend, "Legend"), true);
  assert.equal(matchesCollectionTypeFilter(unit, "Legend"), false);
  assert.equal(matchesCollectionTypeFilter(unit, "Unit"), true);
  assert.equal(matchesCollectionTypeFilter(alt, "Alternate Art"), true);
  assert.equal(matchesCollectionTypeFilter(legend, "Alternate Art"), false);
  assert.equal(matchesCollectionTypeFilter(over, "Overnumbered"), true);
  assert.equal(matchesCollectionTypeFilter(heartsteelOver, "Overnumbered"), true);
  assert.equal(matchesCollectionTypeFilter(signature, "Signature"), true);
  assert.equal(matchesCollectionTypeFilter(heartsteelSig, "Signature"), true);
  assert.equal(matchesCollectionTypeFilter(metal, "Metal"), true);
  assert.equal(matchesCollectionTypeFilter(promo, "Promo"), true);
  assert.equal(matchesCollectionTypeFilter(showcase, "Promo"), false);
  assert.equal(matchesCollectionTypeFilter(promo, "Unit"), true);
  assert.equal(matchesCollectionTypeFilter(legend, "all"), true);
});

test("pesquisa, edição e tipo combinam-se", () => {
  const rows = [
    holding({
      printingId: "ogn-legend",
      finish: "foil",
      quantity: 1,
      name: "Ahri, Nine-Tailed Fox",
      cardType: "Legend",
      setCode: "OGN",
    }),
    holding({
      printingId: "ogn-unit",
      finish: "normal",
      quantity: 1,
      name: "Stalwart Poro",
      cardType: "Unit",
      setCode: "OGN",
    }),
    holding({
      printingId: "sfd-legend",
      finish: "foil",
      quantity: 1,
      name: "Ahri, Nine-Tailed Fox (Metal)",
      cardType: "Legend",
      setCode: "SFD",
      setName: "Spiritforged",
    }),
  ];

  const filtered = filterCollectionHoldings(rows, {
    query: "ahri",
    setCode: "OGN",
    type: "Legend",
  });
  assert.deepEqual(
    filtered.map((row) => row.printingId),
    ["ogn-legend"],
  );
});

test("sem edição escolhida mantém a ordem por preço unitário", () => {
  const groups = sortCollectionGroups(
    groupCollectionRows([
      holding({
        printingId: "cheap",
        finish: "normal",
        quantity: 1,
        name: "Barata",
        eurTrend: 2,
        collectorNumber: 1,
        riftboundId: "ogn-001-298",
      }),
      holding({
        printingId: "dear",
        finish: "foil",
        quantity: 1,
        name: "Cara",
        eurTrend: 12,
        collectorNumber: 40,
        riftboundId: "ogn-040-298",
      }),
      holding({
        printingId: "unknown",
        finish: "normal",
        quantity: 1,
        name: "Sem preço",
        eurTrend: null,
        collectorNumber: 2,
        riftboundId: "ogn-002-298",
      }),
    ]),
    "all",
  );

  assert.deepEqual(
    groups.map((group) => group.printingId),
    ["dear", "cheap", "unknown"],
  );
});

test("com edição escolhida ordena por número e riftboundId", () => {
  const groups = sortGroupsByCollectorNumber(
    groupCollectionRows([
      holding({
        printingId: "alt",
        finish: "normal",
        quantity: 1,
        name: "Ahri (Alternate Art)",
        collectorNumber: 7,
        riftboundId: "ogn-007a-298",
        eurTrend: 20,
      }),
      holding({
        printingId: "base",
        finish: "normal",
        quantity: 1,
        name: "Ahri",
        collectorNumber: 7,
        riftboundId: "ogn-007-298",
        eurTrend: 1,
      }),
      holding({
        printingId: "sig",
        finish: "foil",
        quantity: 1,
        name: "Yasuo (Signature)",
        collectorNumber: 299,
        riftboundId: "ogn-299*-298",
        eurTrend: 50,
      }),
      holding({
        printingId: "over",
        finish: "normal",
        quantity: 1,
        name: "Yasuo (Overnumbered)",
        collectorNumber: 299,
        riftboundId: "ogn-299-298",
        eurTrend: 3,
      }),
      holding({
        printingId: "early",
        finish: "normal",
        quantity: 1,
        name: "Primeira",
        collectorNumber: 1,
        riftboundId: "ogn-001-298",
        eurTrend: 99,
      }),
    ]),
  );

  assert.deepEqual(
    groups.map((group) => group.printingId),
    ["early", "base", "alt", "over", "sig"],
  );
});

test("riftboundId mantém a ordem impressa entre variantes", () => {
  assert.ok(compareRiftboundIds("ogn-007-298", "ogn-007a-298") < 0);
  assert.ok(compareRiftboundIds("ogn-007a-298", "ogn-007b-298") < 0);
  assert.ok(compareRiftboundIds("ogn-299-298", "ogn-299*-298") < 0);
  assert.ok(compareRiftboundIds("ogn-009-298", "ogn-010-298") < 0);
});

test("as opções de edição vêm só das cartas da coleção", () => {
  const options = collectionSetOptions([
    holding({
      printingId: "a",
      finish: "normal",
      quantity: 1,
      setCode: "SFD",
      setName: "Spiritforged",
    }),
    holding({
      printingId: "b",
      finish: "normal",
      quantity: 1,
      setCode: "OGN",
      setName: "Origins",
    }),
    holding({
      printingId: "c",
      finish: "foil",
      quantity: 1,
      setCode: "OGN",
      setName: "Origins",
    }),
  ]);

  assert.deepEqual(options, [
    { setCode: "OGN", setName: "Origins" },
    { setCode: "SFD", setName: "Spiritforged" },
  ]);
});

test("o X da pesquisa da coleção só aparece quando há texto", () => {
  assert.equal(collectionSearchClearVisible(""), false);
  assert.equal(collectionSearchClearVisible("a"), true);
  assert.equal(collectionSearchClearVisible(" "), true);
});

test("os chips de filtro só existem com edição ou tipo activos", () => {
  const setOptions = [
    { setCode: "OGN", setName: "Origins" },
    { setCode: "SFD", setName: "Spiritforged" },
  ];

  assert.deepEqual(
    collectionActiveFilterChips({
      setFilter: "all",
      typeFilter: "all",
      setOptions,
    }),
    [],
  );
  assert.equal(collectionSetFilterLabel("OGN", setOptions), "OGN · Origins");
  assert.deepEqual(
    collectionActiveFilterChips({
      setFilter: "OGN",
      typeFilter: "all",
      setOptions,
    }),
    [{ kind: "set", label: "OGN · Origins" }],
  );
  assert.deepEqual(
    collectionActiveFilterChips({
      setFilter: "all",
      typeFilter: "Legend",
      setOptions,
    }),
    [{ kind: "type", label: "Legend" }],
  );
  assert.deepEqual(
    collectionActiveFilterChips({
      setFilter: "SFD",
      typeFilter: "Promo",
      setOptions,
    }),
    [
      { kind: "set", label: "SFD · Spiritforged" },
      { kind: "type", label: "Promo" },
    ],
  );
});

test("a quantidade ao adicionar começa em 1 e soma-se à coleção", () => {
  assert.equal(clampCollectionAddQuantity(1), 1);
  assert.equal(clampCollectionAddQuantity(0), 1);
  assert.equal(clampCollectionAddQuantity(120), 99);
  assert.equal(nextQuantityAfterCollectionAdd(0, 1), 1);
  assert.equal(nextQuantityAfterCollectionAdd(2, 3), 5);
  assert.equal(nextQuantityAfterCollectionAdd(9998, 5), 9999);
});
