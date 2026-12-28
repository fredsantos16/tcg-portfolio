import type { PortfolioPoint } from "@/lib/collection-summary";
import type { GameFilter, GameSlug } from "@/lib/games";
import type { CardFinishOption } from "@/lib/printings/available-finishes";
import type { HoldingPricePoint } from "@/lib/price-history-math";

export type HoldingEventKind = "baseline" | "add" | "remove";

export type HoldingEvent = {
  id: string;
  printingId: string;
  game: GameSlug;
  finish: CardFinishOption;
  kind: HoldingEventKind;
  quantity: number;
  eurTrend: number | null;
  occurredOn: string;
  occurredAt: string;
};

export type OpenLot = {
  printingId: string;
  game: GameSlug;
  finish: CardFinishOption;
  quantity: number;
  entryTrend: number | null;
  openedOn: string;
  /** `baseline` = cópia que já estava na coleção quando o desempenho começou. */
  kind: "baseline" | "add";
};

/** Desempenho por carta, para o cartão da Coleção. */
export type TileUnitPerformance = {
  gainEur: number;
  ratio: number;
};

export type PerformanceSummary = {
  copies: number;
  pricedCopies: number;
  basisEur: number;
  marketEur: number;
  gainEur: number;
  ratio: number | null;
};

function roundEur(value: number): number {
  return Math.round(value * 100) / 100;
}

function lotKey(printingId: string, finish: CardFinishOption): string {
  return `${printingId}:${finish}`;
}

export function filterEventsByGame(
  events: readonly HoldingEvent[],
  game: GameFilter,
): HoldingEvent[] {
  if (game === "all") {
    return [...events];
  }
  return events.filter((event) => event.game === game);
}

function sortEvents(events: readonly HoldingEvent[]): HoldingEvent[] {
  return [...events].sort((a, b) => {
    const byTime = a.occurredAt.localeCompare(b.occurredAt);
    if (byTime !== 0) return byTime;
    return a.id.localeCompare(b.id);
  });
}

/** Cópias ainda na coleção no fim do dia `throughDate`, ou todas se a data faltar. */
export function replayOpenLots(
  events: readonly HoldingEvent[],
  throughDate?: string,
): OpenLot[] {
  const lots: OpenLot[] = [];

  for (const event of sortEvents(events)) {
    if (throughDate && event.occurredOn > throughDate) {
      break;
    }
    if (event.kind === "remove") {
      let left = event.quantity;
      for (const lot of lots) {
        if (left <= 0) break;
        if (lot.printingId !== event.printingId || lot.finish !== event.finish) {
          continue;
        }
        if (lot.quantity <= 0) continue;
        const take = Math.min(lot.quantity, left);
        lot.quantity -= take;
        left -= take;
      }
      continue;
    }

    lots.push({
      printingId: event.printingId,
      game: event.game,
      finish: event.finish,
      quantity: event.quantity,
      entryTrend: event.eurTrend,
      openedOn: event.occurredOn,
      kind: event.kind === "baseline" ? "baseline" : "add",
    });
  }

  return lots.filter((lot) => lot.quantity > 0);
}

export function summarizePerformance(
  lots: readonly OpenLot[],
  currentTrend: (printingId: string, finish: CardFinishOption) => number | null,
): PerformanceSummary {
  let copies = 0;
  let pricedCopies = 0;
  let basis = 0;
  let market = 0;

  for (const lot of lots) {
    copies += lot.quantity;
    const current = currentTrend(lot.printingId, lot.finish);
    if (lot.entryTrend == null || current == null) {
      continue;
    }
    pricedCopies += lot.quantity;
    basis += lot.entryTrend * lot.quantity;
    market += current * lot.quantity;
  }

  const basisEur = roundEur(basis);
  const marketEur = roundEur(market);
  const gainEur = roundEur(marketEur - basisEur);
  return {
    copies,
    pricedCopies,
    basisEur,
    marketEur,
    gainEur,
    ratio: basisEur > 0 ? gainEur / basisEur : null,
  };
}

/**
 * Desempenho por carta de uma impressão.
 *
 * Só entram cópias com preço de entrada real (`add`). As cópias de baseline
 * ficam de fora: o cartão não mostra um 0 % inventado. Se a carta mistura
 * baseline e cópias posteriores, a média usa só as posteriores.
 * Normal e foil usam o trend de cada acabamento. O valor em euros é a média
 * do ganho ou da perda dessas cópias; a percentagem é a mesma do total.
 */
export function tileUnitPerformance(
  lots: readonly OpenLot[],
  printingId: string,
  currentTrend: (printingId: string, finish: CardFinishOption) => number | null,
): TileUnitPerformance | null {
  let pricedCopies = 0;
  let basis = 0;
  let market = 0;

  for (const lot of lots) {
    if (lot.printingId !== printingId || lot.kind !== "add" || lot.quantity <= 0) {
      continue;
    }
    const current = currentTrend(lot.printingId, lot.finish);
    if (lot.entryTrend == null || current == null) {
      continue;
    }
    pricedCopies += lot.quantity;
    basis += lot.entryTrend * lot.quantity;
    market += current * lot.quantity;
  }

  if (pricedCopies === 0 || basis <= 0) {
    return null;
  }

  const gainEur = roundEur((market - basis) / pricedCopies);
  return {
    gainEur,
    ratio: (market - basis) / basis,
  };
}

function indexPrices(prices: readonly HoldingPricePoint[]) {
  const series = new Map<string, { date: string; eurTrend: number | null }[]>();
  const dates = new Set<string>();
  for (const row of prices) {
    const key = lotKey(row.printingId, row.finish);
    const points = series.get(key) ?? [];
    points.push({ date: row.date, eurTrend: row.eurTrend });
    series.set(key, points);
    dates.add(row.date);
  }
  for (const points of series.values()) {
    points.sort((a, b) => a.date.localeCompare(b.date));
  }
  return { series, dates };
}

function priceOnDate(
  series: Map<string, { date: string; eurTrend: number | null }[]>,
  printingId: string,
  finish: CardFinishOption,
  date: string,
): number | null {
  const points =
    series.get(lotKey(printingId, finish)) ??
    series.get(lotKey(printingId, "normal")) ??
    [];
  let latest: number | null = null;
  for (const point of points) {
    if (point.date > date) break;
    if (point.eurTrend != null) latest = point.eurTrend;
  }
  return latest;
}

function firstEventDate(events: readonly HoldingEvent[]): string | null {
  let first: string | null = null;
  for (const event of events) {
    if (first == null || event.occurredOn < first) first = event.occurredOn;
  }
  return first;
}

function datesFrom(
  prices: readonly HoldingPricePoint[],
  events: readonly HoldingEvent[],
): string[] {
  const start = firstEventDate(events);
  if (!start) return [];
  const { dates } = indexPrices(prices);
  for (const event of events) {
    if (event.occurredOn >= start) dates.add(event.occurredOn);
  }
  return [...dates].filter((date) => date >= start).sort((a, b) => a.localeCompare(b));
}

/**
 * Desempenho acumulado em cada dia: trend desse dia menos o trend de entrada
 * de cada cópia que ainda estava na coleção.
 */
export function performanceHistory(
  events: readonly HoldingEvent[],
  prices: readonly HoldingPricePoint[],
): PortfolioPoint[] {
  const dates = datesFrom(prices, events);
  if (dates.length === 0) return [];
  const { series } = indexPrices(prices);

  return dates.map((date) => {
    const lots = replayOpenLots(events, date);
    let gain = 0;
    for (const lot of lots) {
      const current = priceOnDate(series, lot.printingId, lot.finish, date);
      if (lot.entryTrend == null || current == null) continue;
      gain += (current - lot.entryTrend) * lot.quantity;
    }
    return { date, totalEurTrend: roundEur(gain) };
  });
}

/** Valor das cópias que estavam na coleção em cada dia, aos preços desse dia. */
export function valueHistoryFromLots(
  events: readonly HoldingEvent[],
  prices: readonly HoldingPricePoint[],
): PortfolioPoint[] {
  const dates = datesFrom(prices, events);
  if (dates.length === 0) return [];
  const { series } = indexPrices(prices);

  return dates.map((date) => {
    const lots = replayOpenLots(events, date);
    let total = 0;
    for (const lot of lots) {
      const current = priceOnDate(series, lot.printingId, lot.finish, date);
      if (current == null) continue;
      total += current * lot.quantity;
    }
    return { date, totalEurTrend: roundEur(total) };
  });
}
