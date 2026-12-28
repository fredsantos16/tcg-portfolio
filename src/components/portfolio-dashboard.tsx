"use client";

import { useMemo, useState } from "react";
import { PageHeader } from "@/components/page-header";
import {
  PortfolioOverview,
  type PortfolioChartMode,
} from "@/components/portfolio-overview";
import { TcgFilter } from "@/components/tcg-filter";
import { summarizeCollection, type PortfolioPoint } from "@/lib/collection-summary";
import { filterHoldingsByGame } from "@/lib/collection-groups";
import {
  filterEventsByGame,
  performanceHistory,
  replayOpenLots,
  summarizePerformance,
  valueHistoryFromLots,
  type HoldingEvent,
} from "@/lib/collection-performance";
import type { GameFilter } from "@/lib/games";
import type { PortfolioHolding } from "@/lib/portfolio-types";
import {
  collectionUsesSingleGame,
  reconstructHoldingsHistory,
  type HoldingPricePoint,
} from "@/lib/price-history-math";

export function PortfolioDashboard({
  holdings,
  snapshotPoints,
  priceHistory,
  holdingEvents,
}: {
  holdings: PortfolioHolding[];
  snapshotPoints: PortfolioPoint[];
  priceHistory: HoldingPricePoint[];
  holdingEvents: HoldingEvent[];
}) {
  const [gameFilter, setGameFilter] = useState<GameFilter>("all");
  const [chartMode, setChartMode] = useState<PortfolioChartMode>("value");

  const filteredHoldings = useMemo(
    () => filterHoldingsByGame(holdings, gameFilter),
    [holdings, gameFilter],
  );
  const totals = useMemo(() => summarizeCollection(filteredHoldings), [filteredHoldings]);
  const filteredEvents = useMemo(
    () => filterEventsByGame(holdingEvents, gameFilter),
    [holdingEvents, gameFilter],
  );

  const points = useMemo(() => {
    if (gameFilter === "all") {
      return snapshotPoints;
    }
    if (filteredHoldings.length === 0 && filteredEvents.length === 0) {
      return [];
    }
    // Com um único TCG na coleção, o histórico diário já é o desse jogo
    // e inclui alterações de quantidade.
    if (collectionUsesSingleGame(holdings, gameFilter)) {
      return snapshotPoints;
    }
    // Vários jogos: o valor de cada dia segue as cópias que estavam na coleção.
    const fromLots = valueHistoryFromLots(filteredEvents, priceHistory);
    if (fromLots.length > 0) {
      return fromLots;
    }
    return reconstructHoldingsHistory(filteredHoldings, priceHistory);
  }, [
    filteredEvents,
    filteredHoldings,
    gameFilter,
    holdings,
    priceHistory,
    snapshotPoints,
  ]);

  const performance = useMemo(() => {
    const prices = new Map(
      filteredHoldings.map((holding) => [
        `${holding.printingId}:${holding.finish}`,
        holding.eurTrend,
      ]),
    );
    return summarizePerformance(replayOpenLots(filteredEvents), (printingId, finish) => {
      return prices.get(`${printingId}:${finish}`) ?? prices.get(`${printingId}:normal`) ?? null;
    });
  }, [filteredEvents, filteredHoldings]);

  const performancePoints = useMemo(
    () => performanceHistory(filteredEvents, priceHistory),
    [filteredEvents, priceHistory],
  );

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        title="Valor da coleção"
        subtitle="Estimativa em euros com base nos preços de tendência da Cardmarket. Não é atualizada em tempo real."
      />
      <TcgFilter
        value={gameFilter}
        onChange={setGameFilter}
        label="Filtrar valor por TCG"
      />
      <PortfolioOverview
        totals={totals}
        points={points}
        performance={performance}
        performancePoints={performancePoints}
        chartMode={chartMode}
        onChartModeChange={setChartMode}
        showHeader={false}
      />
    </div>
  );
}
