import assert from "node:assert/strict";
import { test } from "node:test";
import {
  filterEventsByGame,
  performanceHistory,
  replayOpenLots,
  summarizePerformance,
  tileUnitPerformance,
  valueHistoryFromLots,
  type HoldingEvent,
} from "../src/lib/collection-performance";
import { formatTilePerformancePt } from "../src/lib/format";

function event(
  partial: Partial<HoldingEvent> & Pick<HoldingEvent, "id" | "kind" | "quantity" | "occurredOn">,
): HoldingEvent {
  return {
    printingId: "repulse",
    game: "riftbound",
    finish: "normal",
    eurTrend: 5,
    occurredAt: `${partial.occurredOn}T12:00:00.000Z`,
    ...partial,
  };
}

test("três cópias em dias diferentes usam a média dos trends de entrada", () => {
  const events = [
    event({ id: "a", kind: "add", quantity: 1, eurTrend: 5, occurredOn: "2026-12-01" }),
    event({ id: "b", kind: "add", quantity: 1, eurTrend: 4, occurredOn: "2026-12-02" }),
    event({ id: "c", kind: "add", quantity: 1, eurTrend: 6, occurredOn: "2026-12-03" }),
  ];
  const summary = summarizePerformance(replayOpenLots(events), () => 6);
  assert.equal(summary.copies, 3);
  assert.equal(summary.basisEur, 15);
  assert.equal(summary.marketEur, 18);
  assert.equal(summary.gainEur, 3);
  assert.equal(summary.ratio, 0.2);
});

test("tirar uma cópia remove a mais antiga", () => {
  const events = [
    event({ id: "a", kind: "add", quantity: 1, eurTrend: 5, occurredOn: "2026-12-01" }),
    event({ id: "b", kind: "add", quantity: 1, eurTrend: 4, occurredOn: "2026-12-02" }),
    event({ id: "c", kind: "add", quantity: 1, eurTrend: 6, occurredOn: "2026-12-03" }),
    event({ id: "d", kind: "remove", quantity: 1, eurTrend: null, occurredOn: "2026-12-04" }),
  ];
  const lots = replayOpenLots(events);
  assert.deepEqual(
    lots.map((lot) => lot.entryTrend),
    [4, 6],
  );
  const summary = summarizePerformance(lots, () => 6);
  assert.equal(summary.basisEur, 10);
  assert.equal(summary.gainEur, 2);
});

test("normal e foil não misturam o preço de entrada", () => {
  const events = [
    event({ id: "a", kind: "add", quantity: 2, finish: "normal", eurTrend: 4, occurredOn: "2026-12-01" }),
    event({ id: "b", kind: "add", quantity: 1, finish: "foil", eurTrend: 6, occurredOn: "2026-12-01" }),
  ];
  const summary = summarizePerformance(replayOpenLots(events), (_id, finish) =>
    finish === "foil" ? 7 : 5,
  );
  assert.equal(summary.basisEur, 14);
  assert.equal(summary.marketEur, 17);
  assert.equal(summary.gainEur, 3);
});

test("o gráfico de desempenho só conta cópias que já tinham entrado", () => {
  const events = [
    event({ id: "a", kind: "baseline", quantity: 1, eurTrend: 5, occurredOn: "2026-12-01" }),
    event({ id: "b", kind: "add", quantity: 1, eurTrend: 8, occurredOn: "2026-12-03" }),
  ];
  const prices = [
    { printingId: "repulse", finish: "normal" as const, date: "2026-12-01", eurTrend: 5 },
    { printingId: "repulse", finish: "normal" as const, date: "2026-12-02", eurTrend: 7 },
    { printingId: "repulse", finish: "normal" as const, date: "2026-12-03", eurTrend: 8 },
  ];
  assert.deepEqual(performanceHistory(events, prices), [
    { date: "2026-12-01", totalEurTrend: 0 },
    { date: "2026-12-02", totalEurTrend: 2 },
    { date: "2026-12-03", totalEurTrend: 3 },
  ]);
  assert.deepEqual(valueHistoryFromLots(events, prices), [
    { date: "2026-12-01", totalEurTrend: 5 },
    { date: "2026-12-02", totalEurTrend: 7 },
    { date: "2026-12-03", totalEurTrend: 16 },
  ]);
});

test("cópias sem preço de entrada ficam de fora do desempenho", () => {
  const events = [
    event({ id: "a", kind: "add", quantity: 1, eurTrend: 5, occurredOn: "2026-12-01" }),
    event({ id: "b", kind: "add", quantity: 1, eurTrend: null, occurredOn: "2026-12-02" }),
  ];
  const summary = summarizePerformance(replayOpenLots(events), () => 6);
  assert.equal(summary.copies, 2);
  assert.equal(summary.pricedCopies, 1);
  assert.equal(summary.gainEur, 1);
  assert.equal(filterEventsByGame(events, "riftbound").length, 2);
});

test("o cartão mostra o ganho médio por carta e a mesma percentagem", () => {
  const events = [
    event({ id: "a", kind: "add", quantity: 1, eurTrend: 5, occurredOn: "2026-12-01" }),
    event({ id: "b", kind: "add", quantity: 1, eurTrend: 4, occurredOn: "2026-12-02" }),
    event({ id: "c", kind: "add", quantity: 1, eurTrend: 6, occurredOn: "2026-12-03" }),
  ];
  const performance = tileUnitPerformance(replayOpenLots(events), "repulse", () => 6);
  assert.ok(performance);
  assert.equal(performance.gainEur, 1);
  assert.equal(performance.ratio, 0.2);
  assert.equal(formatTilePerformancePt(0.42, 0.08), "+0,42€ (+8%)");
  assert.equal(formatTilePerformancePt(-0.42, -0.08), "-0,42€ (-8%)");
});

test("cópias só de baseline deixam o desempenho do cartão em branco", () => {
  const events = [
    event({ id: "a", kind: "baseline", quantity: 2, eurTrend: 5, occurredOn: "2026-12-01" }),
  ];
  assert.equal(tileUnitPerformance(replayOpenLots(events), "repulse", () => 7), null);
});

test("mistura de baseline e cópia posterior usa só o preço de entrada real", () => {
  const events = [
    event({ id: "a", kind: "baseline", quantity: 1, eurTrend: 5, occurredOn: "2026-12-01" }),
    event({ id: "b", kind: "add", quantity: 1, eurTrend: 8, occurredOn: "2026-12-03" }),
  ];
  const performance = tileUnitPerformance(replayOpenLots(events), "repulse", () => 10);
  assert.ok(performance);
  assert.equal(performance.gainEur, 2);
  assert.equal(performance.ratio, 0.25);
});

test("o cartão trata normal e foil em separado e respeita o FIFO", () => {
  const events = [
    event({
      id: "a",
      kind: "add",
      quantity: 1,
      finish: "normal",
      eurTrend: 4,
      occurredOn: "2026-12-01",
    }),
    event({
      id: "b",
      kind: "add",
      quantity: 1,
      finish: "foil",
      eurTrend: 6,
      occurredOn: "2026-12-01",
    }),
    event({
      id: "c",
      kind: "add",
      quantity: 1,
      finish: "normal",
      eurTrend: 5,
      occurredOn: "2026-12-02",
    }),
    event({
      id: "d",
      kind: "remove",
      quantity: 1,
      finish: "normal",
      eurTrend: null,
      occurredOn: "2026-12-03",
    }),
  ];
  const lots = replayOpenLots(events);
  assert.deepEqual(
    lots.map((lot) => [lot.finish, lot.kind, lot.entryTrend]),
    [
      ["foil", "add", 6],
      ["normal", "add", 5],
    ],
  );
  const performance = tileUnitPerformance(lots, "repulse", (_id, finish) =>
    finish === "foil" ? 7 : 6,
  );
  assert.ok(performance);
  assert.equal(performance.gainEur, 1);
  assert.equal(performance.ratio, 2 / 11);
});
