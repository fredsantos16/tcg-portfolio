import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cheapestTrendForPrintings,
  compareDecklist,
  printingIdsForDecklistName,
  buildDecklistCatalogIndex,
} from "../src/lib/decklist/compare";
import { decklistNameKey } from "../src/lib/decklist/names";
import { parseDecklist } from "../src/lib/decklist/parse";
import type { LatestPriceMap } from "../src/lib/pricing";

const SAMPLE_DECKLIST = `Legend:
1 Sett, The Boss

Champion:
1 Sett, Kingpin

MainDeck:
2 Rengar, Trophy Hunter
2 Kayle, Justified
3 Fiora, Victorious
3 Irresistible Faefolk
1 Nidalee, Cat Form
2 Vi, Peacekeeper
3 Trifarian Captain
2 Ruin Runner
3 First Mate
3 Pit Rookie
1 Kinkou Initiate
3 Showstopper
2 Rampage
3 Call to Glory
3 Punch First
3 Pillaged Armory

Battlefields:
1 Monastery of Hirana
1 Amateur Recital
1 Valley of Idols

Rune Pool:
6 Body Rune
6 Order Rune

Sideboard:
1 Mordekaiser, Dominating
1 Vi, Peacekeeper
2 Stalwart Goatherd
3 Decree of Strength
2 Repulse
1 Rampage
`;

const CATALOG = [
  {
    id: "sett-base",
    oracleId: "oracle-sett-boss",
    name: "Sett, The Boss",
    cleanName: "Sett, The Boss",
  },
  {
    id: "sett-metal",
    oracleId: "oracle-sett-boss",
    name: "Sett, The Boss (Metal)",
    cleanName: "Sett, The Boss",
  },
  {
    id: "sett-kingpin",
    oracleId: "oracle-sett-kingpin",
    name: "Sett, Kingpin",
    cleanName: "Sett, Kingpin",
  },
  {
    id: "kayle-base",
    oracleId: "oracle-kayle",
    name: "Kayle, Justified",
    cleanName: "Kayle, Justified",
  },
  {
    id: "kayle-alt",
    oracleId: "oracle-kayle",
    name: "Kayle, Justified (Alternate Art)",
    cleanName: "Kayle, Justified",
  },
  {
    id: "kayle-champ",
    oracleId: "oracle-kayle",
    name: "Kayle, Justified (Champion)",
    cleanName: "Kayle, Justified",
  },
  {
    id: "vi-base",
    oracleId: "oracle-vi",
    name: "Vi, Peacekeeper",
    cleanName: "Vi, Peacekeeper",
  },
  {
    id: "vi-foil-print",
    oracleId: "oracle-vi",
    name: "Vi, Peacekeeper (Overnumbered)",
    cleanName: "Vi, Peacekeeper",
  },
  {
    id: "rampage-a",
    oracleId: "oracle-rampage",
    name: "Rampage",
    cleanName: "Rampage",
  },
  {
    id: "rampage-b",
    oracleId: "oracle-rampage",
    name: "Rampage",
    cleanName: "Rampage",
  },
  {
    id: "kaisa",
    oracleId: "oracle-kaisa",
    name: "Kai'Sa, Survivor",
    cleanName: "Kai'Sa, Survivor",
  },
  {
    id: "hold-em",
    oracleId: null,
    name: "Hold 'Em",
    cleanName: "Hold 'Em",
  },
  {
    id: "body-rune",
    oracleId: "oracle-body-rune",
    name: "Body Rune",
    cleanName: "Body Rune",
  },
  {
    id: "rengar",
    oracleId: "oracle-rengar",
    name: "Rengar, Trophy Hunter",
    cleanName: "Rengar, Trophy Hunter",
  },
];

function prices(entries: Record<string, number | null>): LatestPriceMap {
  const map: LatestPriceMap = new Map();
  for (const [key, eurTrend] of Object.entries(entries)) {
    map.set(key, { eurLow: eurTrend, eurTrend });
  }
  return map;
}

test("lê a lista de exemplo, ignora a Rune Pool e soma MainDeck com Sideboard", () => {
  const parsed = parseDecklist(SAMPLE_DECKLIST);
  const byName = Object.fromEntries(parsed.cards.map((card) => [card.name, card.quantity]));

  assert.equal(byName["Sett, The Boss"], 1);
  assert.equal(byName["Sett, Kingpin"], 1);
  assert.equal(byName["Vi, Peacekeeper"], 3);
  assert.equal(byName["Rampage"], 3);
  assert.equal(byName["Monastery of Hirana"], 1);
  assert.equal(byName["Body Rune"], undefined);
  assert.equal(byName["Order Rune"], undefined);
  assert.equal(parsed.unrecognizedLines.length, 0);
  assert.equal(
    parsed.cards.reduce((sum, card) => sum + card.quantity, 0),
    1 + 1 + 39 + 3 + 10,
  );
});

test("aceita cabeçalhos com outra capitalização, linhas em branco e 2x", () => {
  const parsed = parseDecklist(`
legend:
1 Sett, The Boss

MAIN DECK:
2x Kayle, Justified

rune pool:
6 Body Rune
`);
  const byName = Object.fromEntries(parsed.cards.map((card) => [card.name, card.quantity]));
  assert.equal(byName["Sett, The Boss"], 1);
  assert.equal(byName["Kayle, Justified"], 2);
  assert.equal(byName["Body Rune"], undefined);
});

test("normaliza nomes reais do catálogo com vírgulas e apóstrofos", () => {
  assert.equal(decklistNameKey("  Kai'Sa, Survivor  "), decklistNameKey("Kai'Sa, Survivor"));
  assert.equal(decklistNameKey("Kai’Sa, Survivor"), decklistNameKey("Kai'Sa, Survivor"));
  assert.equal(decklistNameKey("Hold 'Em"), decklistNameKey("Hold 'Em"));
  assert.equal(
    decklistNameKey("Kayle, Justified (Alternate Art)"),
    decklistNameKey("Kayle, Justified"),
  );
});

test("qualquer impressão e acabamento da mesma carta conta como cópia", () => {
  const parsed = parseDecklist("MainDeck:\n2 Kayle, Justified\n");
  const result = compareDecklist({
    parsed,
    catalog: CATALOG,
    holdings: [
      { printingId: "kayle-alt", quantity: 1 },
      { printingId: "kayle-champ", quantity: 1 },
    ],
    prices: prices({
      "kayle-base:normal": 4,
      "kayle-alt:foil": 12,
    }),
  });
  assert.equal(result.missing.length, 0);
  assert.equal(result.complete, true);
});

test("escolhe o trend mais baixo entre impressões e acabamentos", () => {
  const map = prices({
    "vi-base:normal": 2.5,
    "vi-base:foil": 8,
    "vi-foil-print:normal": 1.2,
    "vi-foil-print:foil": 3,
  });
  assert.equal(cheapestTrendForPrintings(map, ["vi-base", "vi-foil-print"]), 1.2);

  const parsed = parseDecklist("MainDeck:\n2 Vi, Peacekeeper\n");
  const result = compareDecklist({
    parsed,
    catalog: CATALOG,
    holdings: [],
    prices: map,
  });
  assert.equal(result.missing.length, 1);
  assert.equal(result.missing[0]?.unitTrend, 1.2);
  assert.equal(result.missing[0]?.missing, 2);
  assert.equal(result.missing[0]?.lineTotal, 2.4);
  assert.equal(result.totalEur, 2.4);
  assert.equal(result.partial, false);
});

test("mostra só as cartas em falta e esconde as que já estão completas", () => {
  const parsed = parseDecklist("MainDeck:\n2 Rampage\n1 Sett, The Boss\n");
  const result = compareDecklist({
    parsed,
    catalog: CATALOG,
    holdings: [
      { printingId: "rampage-a", quantity: 1 },
      { printingId: "sett-metal", quantity: 1 },
    ],
    prices: prices({
      "rampage-a:normal": 0.5,
      "rampage-b:foil": 0.4,
      "sett-base:normal": 10,
    }),
  });
  assert.deepEqual(
    result.missing.map((card) => card.name),
    ["Rampage"],
  );
  assert.equal(result.missing[0]?.owned, 1);
  assert.equal(result.missing[0]?.missing, 1);
  assert.equal(result.complete, false);
});

test("nomes fora do catálogo aparecem como não reconhecidos", () => {
  const parsed = parseDecklist("MainDeck:\n2 Carta Inventada\n1 Rampage\nisto não é uma linha\n");
  const result = compareDecklist({
    parsed,
    catalog: CATALOG,
    holdings: [],
    prices: prices({ "rampage-a:normal": 0.5 }),
  });
  assert.equal(result.complete, false);
  assert.deepEqual(
    result.unrecognized.map((card) => card.name).sort(),
    ["Carta Inventada", "isto não é uma linha"],
  );
  assert.equal(result.missing[0]?.name, "Rampage");
});

test("carta sem trend fica na lista e o total fica parcial", () => {
  const parsed = parseDecklist("MainDeck:\n2 Rampage\n1 Sett, The Boss\n");
  const result = compareDecklist({
    parsed,
    catalog: CATALOG,
    holdings: [],
    prices: prices({
      "rampage-a:normal": 0.5,
      "sett-base:normal": null,
      "sett-metal:foil": null,
    }),
  });
  const sett = result.missing.find((card) => card.name === "Sett, The Boss");
  const rampage = result.missing.find((card) => card.name === "Rampage");
  assert.equal(sett?.unitTrend, null);
  assert.equal(sett?.lineTotal, null);
  assert.equal(rampage?.lineTotal, 1);
  assert.equal(result.totalEur, 1);
  assert.equal(result.partial, true);
  assert.equal(result.pricedMissingCopies, 2);
  assert.equal(result.missingCopies, 3);
});

test("oracleId agrupa metal e arte alternativa mesmo com nomes diferentes", () => {
  const index = buildDecklistCatalogIndex(CATALOG);
  const ids = printingIdsForDecklistName(index, "Sett, The Boss");
  assert.deepEqual(ids.sort(), ["sett-base", "sett-metal"]);
});
