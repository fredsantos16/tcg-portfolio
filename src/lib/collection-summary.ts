type PricedRow = {
  quantity: number;
  eurTrend: number | null;
  eurLow?: number | null;
};

export function summarizeCollection(rows: readonly PricedRow[]) {
  let cardCount = 0;
  let pricedCount = 0;
  let lowCount = 0;
  let trend = 0;
  let low = 0;

  for (const { quantity, eurTrend, eurLow } of rows) {
    cardCount += quantity;
    if (eurTrend != null) {
      pricedCount += quantity;
      trend += eurTrend * quantity;
    }
    if (eurLow != null) {
      lowCount += quantity;
      low += eurLow * quantity;
    }
  }

  return {
    holdingsCount: rows.length,
    cardCount,
    pricedCount,
    lowCount,
    totalEurTrend: Math.round(trend * 100) / 100,
    totalEurLow: Math.round(low * 100) / 100,
  };
}

export function countUniqueCards(
  rows: readonly { oracleId: string | null; printingId: string }[],
) {
  // O catálogo nem sempre fornece a identidade comum às diferentes edições.
  return new Set(rows.map((row) => row.oracleId ?? row.printingId)).size;
}

export type PortfolioPoint = { date: string; totalEurTrend: number };

/** Os registos chegam do mais recente para o mais antigo. */
export function portfolioHistory(points: readonly PortfolioPoint[]) {
  // O registo da criação da conta pode ser zero antes da primeira carta.
  const ordered = [...points].reverse();
  const start = ordered.findIndex((point) => point.totalEurTrend > 0);
  const history = start < 0 ? [] : ordered.slice(start);
  const previous = history.at(-2);
  const latest = history.at(-1);

  // Um zero histórico pode significar que não havia preços disponíveis.
  if (!previous || !latest || previous.totalEurTrend <= 0 || latest.totalEurTrend <= 0) {
    return { history, change: null };
  }
  const amount = Math.round((latest.totalEurTrend - previous.totalEurTrend) * 100) / 100;
  return {
    history,
    change: {
      amount,
      ratio: amount / previous.totalEurTrend,
      from: previous.date,
      to: latest.date,
    },
  };
}
