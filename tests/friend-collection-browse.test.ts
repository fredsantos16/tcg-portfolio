import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  browseFriendCollection,
  friendEntriesToHoldings,
  type FriendCollectionEntry,
} from "../src/lib/friend-collection";

function entry(
  partial: Partial<FriendCollectionEntry> &
    Pick<FriendCollectionEntry, "printingId" | "finish" | "quantity">,
): FriendCollectionEntry {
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

const sampleEntries: FriendCollectionEntry[] = [
  entry({
    printingId: "cheap",
    finish: "normal",
    quantity: 2,
    name: "Stalwart Poro",
    cardType: "Unit",
    collectorNumber: 12,
    riftboundId: "ogn-012-298",
    eurTrend: 1.5,
  }),
  entry({
    printingId: "dear",
    finish: "foil",
    quantity: 1,
    name: "Ahri, Nine-Tailed Fox",
    cardType: "Legend",
    collectorNumber: 7,
    riftboundId: "ogn-007-298",
    eurTrend: 12,
    availableFinishes: ["foil"],
  }),
  entry({
    printingId: "dear",
    finish: "normal",
    quantity: 1,
    name: "Ahri, Nine-Tailed Fox",
    cardType: "Legend",
    collectorNumber: 7,
    riftboundId: "ogn-007-298",
    eurTrend: 4,
    availableFinishes: ["normal", "foil"],
  }),
  entry({
    printingId: "battlefield",
    finish: "normal",
    quantity: 1,
    name: "Vilemaw's Lair",
    cardType: "Battlefield",
    collectorNumber: 295,
    riftboundId: "ogn-295-298",
    eurTrend: 3,
  }),
  entry({
    printingId: "sfd-unit",
    finish: "normal",
    quantity: 1,
    name: "Sett, The Boss",
    setCode: "SFD",
    setName: "Spiritforged",
    cardType: "Unit",
    collectorNumber: 20,
    riftboundId: "sfd-020-221",
    eurTrend: 8,
  }),
  entry({
    printingId: "promo",
    finish: "normal",
    quantity: 1,
    name: "Annie (Champion)",
    setCode: "OPP",
    setName: "Organized Play Promos",
    cardType: "Unit",
    collectorNumber: 1,
    riftboundId: "opp-001-001",
    rarity: "Promo",
    eurTrend: 2,
  }),
];

test("as linhas da coleção do amigo mapeiam os campos da pesquisa e dos filtros", () => {
  const holdings = friendEntriesToHoldings([
    entry({
      printingId: "ahri",
      finish: "foil",
      quantity: 1,
      name: "Ahri, Nine-Tailed Fox",
      setName: "Origins",
      collectorNumber: 7,
      riftboundId: "ogn-007a-298",
      rarity: "Showcase",
      availableFinishes: [],
    }),
  ]);

  assert.equal(holdings[0]?.setName, "Origins");
  assert.equal(holdings[0]?.collectorNumber, 7);
  assert.equal(holdings[0]?.riftboundId, "ogn-007a-298");
  assert.equal(holdings[0]?.rarity, "Showcase");
  assert.deepEqual(holdings[0]?.availableFinishes, ["foil"]);
});

test("sem edição a coleção do amigo ordena pelo preço unitário", () => {
  const result = browseFriendCollection(friendEntriesToHoldings(sampleEntries), {
    gameFilter: "all",
    query: "",
    setFilter: "all",
    typeFilter: "all",
  });

  assert.deepEqual(
    result.groups.map((group) => group.printingId),
    ["dear", "sfd-unit", "battlefield", "promo", "cheap"],
  );
  assert.equal(result.groups[0]?.totalQuantity, 2);
});

test("com edição a coleção do amigo ordena pelo número de coleção", () => {
  const result = browseFriendCollection(friendEntriesToHoldings(sampleEntries), {
    gameFilter: "all",
    query: "",
    setFilter: "OGN",
    typeFilter: "all",
  });

  assert.deepEqual(
    result.groups.map((group) => group.printingId),
    ["dear", "cheap", "battlefield"],
  );
});

test("pesquisa, edição, tipo e Promo combinam-se na coleção do amigo", () => {
  const rows = friendEntriesToHoldings(sampleEntries);

  const search = browseFriendCollection(rows, {
    gameFilter: "all",
    query: "vilemaw",
    setFilter: "all",
    typeFilter: "all",
  });
  assert.deepEqual(
    search.groups.map((group) => group.printingId),
    ["battlefield"],
  );

  const type = browseFriendCollection(rows, {
    gameFilter: "all",
    query: "",
    setFilter: "all",
    typeFilter: "Legend",
  });
  assert.deepEqual(
    type.groups.map((group) => group.printingId),
    ["dear"],
  );

  const promo = browseFriendCollection(rows, {
    gameFilter: "all",
    query: "",
    setFilter: "all",
    typeFilter: "Promo",
  });
  assert.deepEqual(
    promo.groups.map((group) => group.printingId),
    ["promo"],
  );

  const combined = browseFriendCollection(rows, {
    gameFilter: "all",
    query: "ahri",
    setFilter: "OGN",
    typeFilter: "Legend",
  });
  assert.deepEqual(
    combined.groups.map((group) => group.printingId),
    ["dear"],
  );
});

test("o valor estimado da coleção do amigo segue o filtro de TCG", () => {
  const rows = friendEntriesToHoldings(sampleEntries);
  const all = browseFriendCollection(rows, {
    gameFilter: "all",
    query: "",
    setFilter: "all",
    typeFilter: "all",
  });
  const riftbound = browseFriendCollection(rows, {
    gameFilter: "riftbound",
    query: "",
    setFilter: "all",
    typeFilter: "all",
  });

  assert.equal(all.totals.cardCount, 7);
  assert.equal(riftbound.totals.cardCount, 7);
  assert.equal(all.totals.totalEurTrend, riftbound.totals.totalEurTrend);
});

test("a vista da coleção do amigo reutiliza os controlos da Coleção e fica só de leitura", () => {
  const source = readFileSync(
    new URL("../src/components/friend-collection-browser.tsx", import.meta.url),
    "utf8",
  );

  assert.match(source, /Pesquisar na coleção/);
  assert.match(source, /Limpar pesquisa/);
  assert.match(source, /CollectionFilterControls/);
  assert.match(source, /TcgFilter/);
  assert.match(source, /Grelha/);
  assert.match(source, /Lista/);
  assert.match(source, /CardArtImage/);
  assert.match(source, /cardType=\{group\.cardType\}/);
  assert.match(source, /Coleção de \$\{displayName\}/);
  assert.match(source, /Só leitura — vês o que este amigo partilhou contigo\./);
  assert.match(source, /Valor estimado/);
  assert.match(source, /Voltar aos amigos/);
  assert.doesNotMatch(source, /Adicionar carta/);
  assert.doesNotMatch(source, /Scan rápido/);
  assert.doesNotMatch(source, /Mais uma /);
  assert.doesNotMatch(source, /Menos uma /);
  assert.doesNotMatch(source, /\/api\/collection/);
});
