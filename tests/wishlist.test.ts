import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { LatestPriceMap } from "../src/lib/pricing";
import {
  addWishlistQuantity,
  collectWishlistSaveRows,
  matchWishlistName,
  WISHLIST_QUANTITY_MAX,
} from "../src/lib/wishlist/match";
import { buildWishlistView } from "../src/lib/wishlist/view";
import { groupWishlistSearchHits } from "../src/lib/wishlist/search";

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
    id: "nameless",
    oracleId: null,
    name: "Carta Sem Oracle",
    cleanName: "Carta Sem Oracle",
  },
];

function prices(entries: Record<string, number | null>): LatestPriceMap {
  const map: LatestPriceMap = new Map();
  for (const [key, eurTrend] of Object.entries(entries)) {
    map.set(key, { eurLow: eurTrend, eurTrend });
  }
  return map;
}

test("metal e base partilham a mesma identidade de desejo", () => {
  const base = matchWishlistName(CATALOG, "Sett, The Boss");
  const metal = matchWishlistName(CATALOG, "Sett, The Boss (Metal)");
  assert.equal(base?.identityKey, "oracle:oracle-sett-boss");
  assert.equal(metal?.identityKey, base?.identityKey);
});

test("sem oracleId a identidade usa o nome canónico", () => {
  const match = matchWishlistName(CATALOG, "Carta Sem Oracle");
  assert.equal(match?.identityKey, "name:carta sem oracle");
  assert.equal(match?.oracleId, null);
});

test("guardar junta a mesma carta e soma as quantidades", () => {
  const rows = collectWishlistSaveRows(CATALOG, [
    { name: "Rampage", quantity: 2 },
    { name: "Sett, The Boss (Metal)", quantity: 1 },
    { name: "Sett, The Boss", quantity: 1 },
    { name: "Carta Inventada", quantity: 3 },
  ]);
  assert.equal(rows.length, 2);
  const rampage = rows.find((row) => row.name === "Rampage");
  const sett = rows.find((row) => row.identityKey === "oracle:oracle-sett-boss");
  assert.equal(rampage?.quantity, 2);
  assert.equal(sett?.quantity, 2);
});

test("a quantidade guardada não passa o máximo", () => {
  assert.equal(addWishlistQuantity(998, 5), WISHLIST_QUANTITY_MAX);
});

test("a pesquisa da Wishlist junta metal e base numa só carta", () => {
  const grouped = groupWishlistSearchHits([
    {
      id: "sett-metal",
      oracleId: "oracle-sett",
      name: "Sett, The Boss (Metal)",
      setCode: "OGN",
      setName: "Origins",
      imgUrl: "metal.png",
      cardType: "Legend",
      riftboundId: "ogn-001/298",
      collectorNumber: 1,
    },
    {
      id: "sett-base",
      oracleId: "oracle-sett",
      name: "Sett, The Boss",
      setCode: "OGN",
      setName: "Origins",
      imgUrl: "base.png",
      cardType: "Legend",
      riftboundId: "ogn-001/298",
      collectorNumber: 1,
    },
    {
      id: "rampage",
      oracleId: null,
      name: "Rampage",
      setCode: "OGN",
      setName: "Origins",
      imgUrl: null,
      cardType: "Spell",
      riftboundId: "ogn-120/298",
      collectorNumber: 120,
    },
  ]);
  assert.equal(grouped.length, 2);
  assert.equal(grouped[0]?.name, "Sett, The Boss");
  assert.equal(grouped[0]?.id, "sett-base");
  assert.equal(grouped[1]?.name, "Rampage");
});

test("a lista usa o trend mais baixo e fica parcial sem preço", () => {
  const view = buildWishlistView({
    items: [
      { id: "1", oracleId: "oracle-rampage", name: "Rampage", quantity: 2 },
      { id: "2", oracleId: "oracle-sett-boss", name: "Sett, The Boss", quantity: 1 },
    ],
    catalog: CATALOG,
    holdings: [{ printingId: "rampage-a", quantity: 1 }],
    prices: prices({
      "rampage-a:normal": 0.5,
      "rampage-b:foil": 0.4,
      "sett-base:normal": null,
      "sett-metal:foil": null,
    }),
  });

  const rampage = view.cards.find((card) => card.name === "Rampage");
  const sett = view.cards.find((card) => card.name === "Sett, The Boss");
  assert.equal(rampage?.owned, 1);
  assert.equal(rampage?.quantity, 2);
  assert.equal(rampage?.unitTrend, 0.4);
  assert.equal(rampage?.lineTotal, 0.8);
  assert.equal(sett?.unitTrend, null);
  assert.equal(sett?.lineTotal, null);
  assert.equal(view.totalEur, 0.8);
  assert.equal(view.partial, true);
  assert.equal(view.copies, 3);
  assert.equal(view.pricedCopies, 2);
});

test("o atalho Wishlist na Coleção usa coração creme e círculo menta", () => {
  const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
  const source = readFileSync(
    new URL("../src/components/collection-manager.tsx", import.meta.url),
    "utf8",
  );

  assert.match(source, /wishlist-heart-link/);
  assert.match(source, /aria-label="Abrir Wishlist"/);
  assert.match(
    css,
    /\.wishlist-heart-link\s*\{[^}]*color:\s*var\(--brand-off-white\);[^}]*border:\s*1px solid color-mix\(in srgb, var\(--brand-aquamarine\) 70%, transparent\);[^}]*background:\s*color-mix\(in srgb, var\(--brand-aquamarine\) 18%, transparent\);/,
  );
  assert.match(
    css,
    /\.wishlist-heart-link:hover,\s*\.wishlist-heart-link:active\s*\{[^}]*background:\s*color-mix\(in srgb, var\(--brand-aquamarine\) 28%, transparent\);/,
  );
});
