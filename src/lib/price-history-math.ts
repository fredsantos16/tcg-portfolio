import type { PortfolioPoint } from "@/lib/collection-summary";
import type { CardFinishOption } from "@/lib/printings/available-finishes";

export type PriceHistoryPoint = {
  date: string;
  eurTrend: number | null;
};

export type FinishPriceHistory = {
  finish: CardFinishOption;
  points: PriceHistoryPoint[];
};

export type HoldingPricePoint = {
  printingId: string;
  finish: CardFinishOption;
  date: string;
  eurTrend: number | null;
};

export type ValuedHolding = {
  printingId: string;
  finish: CardFinishOption;
  quantity: number;
};

/**
 * Valor das quantidades actuais aos preços de cada dia.
 * Os pontos saem do mais recente para o mais antigo, como o histórico de Valor.
 */
export function reconstructHoldingsHistory(
  holdings: readonly ValuedHolding[],
  prices: readonly HoldingPricePoint[],
): PortfolioPoint[] {
  if (holdings.length === 0 || prices.length === 0) {
    return [];
  }

  const series = new Map<string, { date: string; eurTrend: number | null }[]>();
  const dates = new Set<string>();
  for (const row of prices) {
    const key = `${row.printingId}:${row.finish}`;
    const points = series.get(key) ?? [];
    points.push({ date: row.date, eurTrend: row.eurTrend });
    series.set(key, points);
    dates.add(row.date);
  }

  for (const points of series.values()) {
    points.sort((a, b) => a.date.localeCompare(b.date));
  }

  const orderedDates = [...dates].sort((a, b) => b.localeCompare(a));
  return orderedDates.map((date) => {
    let total = 0;
    for (const holding of holdings) {
      const points =
        series.get(`${holding.printingId}:${holding.finish}`) ??
        series.get(`${holding.printingId}:normal`) ??
        [];
      let latest: number | null = null;
      for (const point of points) {
        if (point.date > date) {
          break;
        }
        if (point.eurTrend != null) {
          latest = point.eurTrend;
        }
      }
      if (latest != null) {
        total += latest * holding.quantity;
      }
    }
    return { date, totalEurTrend: Math.round(total * 100) / 100 };
  });
}

export function collectionUsesSingleGame(
  holdings: readonly { game: string }[],
  game: string,
): boolean {
  return holdings.length > 0 && holdings.every((holding) => holding.game === game);
}
