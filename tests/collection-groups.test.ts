import assert from "node:assert/strict";
import { test } from "node:test";
import {
  displayUnitEurTrend,
  filterHoldingsByGame,
  groupCollectionRows,
  sortGroupsByValueDesc,
  stepperNeedsFinishChoice,
  type CollectionHolding,
} from "../src/lib/collection-groups";
import {
  collectionUsesSingleGame,
  reconstructHoldingsHistory,
} from "../src/lib/price-history-math";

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
    cardType: partial.cardType ?? null,
    collectorNumber: partial.collectorNumber ?? null,
    riftboundId: partial.riftboundId ?? null,
    rarity: partial.rarity ?? null,
    eurTrend: partial.eurTrend ?? 1,
    availableFinishes: partial.availableFinishes ?? ["normal", "foil"],
    ...partial,
  };
}

test("agrupa normal e foil da mesma impressão numa só carta", () => {
  const groups = groupCollectionRows([
    holding({ printingId: "repulse", finish: "normal", quantity: 2, eurTrend: 1.5 }),
    holding({ printingId: "repulse", finish: "foil", quantity: 1, eurTrend: 6 }),
    holding({
      printingId: "other",
      finish: "normal",
      quantity: 1,
      name: "Ahri",
      eurTrend: 10,
      availableFinishes: ["normal"],
    }),
  ]);

  assert.equal(groups.length, 2);
  const repulse = groups.find((group) => group.printingId === "repulse");
  assert.ok(repulse);
  assert.equal(repulse.totalQuantity, 3);
  assert.deepEqual(
    repulse.copies.map((copy) => [copy.finish, copy.quantity]),
    [
      ["normal", 2],
      ["foil", 1],
    ],
  );
  assert.equal(repulse.totalEurTrend, 9);
});

test("o cartão mostra o preço unitário da versão mais cara que se tem", () => {
  const mixed = groupCollectionRows([
    holding({ printingId: "repulse", finish: "normal", quantity: 2, eurTrend: 1.5 }),
    holding({ printingId: "repulse", finish: "foil", quantity: 1, eurTrend: 6 }),
  ])[0]!;
  assert.equal(displayUnitEurTrend(mixed), 6);

  const onlyNormal = groupCollectionRows([
    holding({ printingId: "repulse", finish: "normal", quantity: 2, eurTrend: 1.5 }),
  ])[0]!;
  assert.equal(displayUnitEurTrend(onlyNormal), 1.5);

  const sabotage = groupCollectionRows([
    holding({
      printingId: "sabotage",
      finish: "foil",
      quantity: 2,
      eurTrend: 4.14,
      availableFinishes: ["foil"],
    }),
  ])[0]!;
  assert.equal(displayUnitEurTrend(sabotage), 4.14);
});

test("ordena do preço unitário mais alto para o mais baixo e deixa cartas sem preço no fim", () => {
  const groups = sortGroupsByValueDesc(
    groupCollectionRows([
      holding({
        printingId: "many-cheap",
        finish: "normal",
        quantity: 10,
        name: "Muitas baratas",
        eurTrend: 2,
        availableFinishes: ["normal"],
      }),
      holding({
        printingId: "dear",
        finish: "foil",
        quantity: 1,
        name: "Cara",
        eurTrend: 12,
        availableFinishes: ["foil"],
      }),
      holding({
        printingId: "unknown",
        finish: "normal",
        quantity: 4,
        name: "Sem preço",
        eurTrend: null,
        availableFinishes: ["normal"],
      }),
    ]),
  );

  assert.deepEqual(
    groups.map((group) => group.printingId),
    ["dear", "many-cheap", "unknown"],
  );
});

test("o filtro TCG da coleção não mistura jogos", () => {
  const rows = [
    holding({ printingId: "rb", finish: "normal", quantity: 1 }),
    holding({
      printingId: "other-game",
      finish: "normal",
      quantity: 2,
      game: "riftbound",
    }),
  ];
  assert.equal(filterHoldingsByGame(rows, "all").length, 2);
  assert.equal(filterHoldingsByGame(rows, "riftbound").length, 2);
});

test("mais pergunta o acabamento quando a carta tem duas versões; menos só se ambas estão na coleção", () => {
  const mixed = groupCollectionRows([
    holding({ printingId: "repulse", finish: "normal", quantity: 2 }),
    holding({ printingId: "repulse", finish: "foil", quantity: 1 }),
  ])[0]!;
  assert.equal(stepperNeedsFinishChoice(mixed, "increment"), true);
  assert.equal(stepperNeedsFinishChoice(mixed, "decrement"), true);

  const onlyNormalOwned = groupCollectionRows([
    holding({ printingId: "repulse", finish: "normal", quantity: 2 }),
  ])[0]!;
  assert.equal(stepperNeedsFinishChoice(onlyNormalOwned, "increment"), true);
  assert.equal(stepperNeedsFinishChoice(onlyNormalOwned, "decrement"), false);

  const foilOnly = groupCollectionRows([
    holding({
      printingId: "legend",
      finish: "foil",
      quantity: 1,
      availableFinishes: ["foil"],
    }),
  ])[0]!;
  assert.equal(stepperNeedsFinishChoice(foilOnly, "increment"), false);
  assert.equal(stepperNeedsFinishChoice(foilOnly, "decrement"), false);
});

test("reconstrói o histórico com as quantidades actuais e o último preço conhecido", () => {
  const history = reconstructHoldingsHistory(
    [
      { printingId: "repulse", finish: "normal", quantity: 2 },
      { printingId: "repulse", finish: "foil", quantity: 1 },
    ],
    [
      { printingId: "repulse", finish: "normal", date: "2026-12-26", eurTrend: 1 },
      { printingId: "repulse", finish: "foil", date: "2026-12-26", eurTrend: 5 },
      { printingId: "repulse", finish: "normal", date: "2026-12-27", eurTrend: 1.5 },
      { printingId: "repulse", finish: "foil", date: "2026-12-27", eurTrend: 6 },
    ],
  );

  assert.deepEqual(history, [
    { date: "2026-12-27", totalEurTrend: 9 },
    { date: "2026-12-26", totalEurTrend: 7 },
  ]);
  assert.equal(collectionUsesSingleGame([{ game: "riftbound" }], "riftbound"), true);
  assert.equal(
    collectionUsesSingleGame([{ game: "riftbound" }, { game: "other" }], "riftbound"),
    false,
  );
});
