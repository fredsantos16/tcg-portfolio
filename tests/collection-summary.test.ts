import assert from "node:assert/strict";
import { test } from "node:test";
import {
  countUniqueCards,
  portfolioHistory,
  summarizeCollection,
} from "../src/lib/collection-summary";

test("exemplares, acabamentos e edições da mesma carta contam uma única vez nas únicas", () => {
  const rows = [
    { printingId: "edition-a", oracleId: "card", quantity: 3, eurTrend: 1.65 },
    { printingId: "edition-a", oracleId: "card", quantity: 1, eurTrend: 6.05 },
    { printingId: "edition-b", oracleId: "card", quantity: 2, eurTrend: 5.5 },
    { printingId: "other", oracleId: null, quantity: 2, eurTrend: null },
    { printingId: "other", oracleId: null, quantity: 1, eurTrend: null },
  ];
  assert.equal(countUniqueCards(rows), 2);
  assert.deepEqual(summarizeCollection(rows), {
    holdingsCount: 5,
    cardCount: 9,
    pricedCount: 6,
    lowCount: 0,
    totalEurTrend: 22,
    totalEurLow: 0,
  });
});

test("coleção vazia, preço em falta e preço zero são estados distintos", () => {
  assert.equal(summarizeCollection([]).cardCount, 0);
  assert.equal(countUniqueCards([]), 0);
  const missing = summarizeCollection([{ quantity: 2, eurTrend: null, eurLow: 1.25 }]);
  assert.equal(missing.cardCount, 2);
  assert.equal(missing.pricedCount, 0);
  assert.equal(missing.totalEurLow, 2.5);
  assert.equal(missing.lowCount, 2);
  assert.equal(summarizeCollection([{ quantity: 1, eurTrend: 0 }]).pricedCount, 1);
});

function recent(...values: number[]) {
  return values.map((totalEurTrend, index) => ({
    date: `2026-12-${24 - index}`,
    totalEurTrend,
  }));
}

test("ignora zeros iniciais sem apagar o histórico de uma coleção esvaziada", () => {
  assert.deepEqual(portfolioHistory([]), { history: [], change: null });
  assert.deepEqual(portfolioHistory(recent(0, 0)), { history: [], change: null });
  assert.deepEqual(portfolioHistory(recent(22, 0)), { history: recent(22), change: null });
  const cleared = portfolioHistory(recent(0, 22, 0));
  assert.deepEqual(cleared.history.map((p) => p.totalEurTrend), [22, 0]);
  assert.equal(cleared.change, null);
  assert.equal(portfolioHistory(recent(10, 0, 22)).change, null);
});

test("compara os dois últimos registos em euros e em percentagem", () => {
  const { history, change } = portfolioHistory(recent(22, 20, 10, 0));
  assert.deepEqual(history.map((p) => p.totalEurTrend), [10, 20, 22]);
  assert.deepEqual(change, { amount: 2, ratio: 0.1, from: "2026-12-23", to: "2026-12-24" });
  assert.equal(portfolioHistory(recent(10.11, 10.2)).change?.amount, -0.09);
  assert.equal(portfolioHistory(recent(10, 10)).change?.ratio, 0);
});
