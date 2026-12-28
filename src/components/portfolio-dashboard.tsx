"use client";

import { useMemo, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { PortfolioOverview } from "@/components/portfolio-overview";
import { TcgFilter } from "@/components/tcg-filter";
import { summarizeCollection, type PortfolioPoint } from "@/lib/collection-summary";
import { filterHoldingsByGame } from "@/lib/collection-groups";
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
}: {
  holdings: PortfolioHolding[];
  snapshotPoints: PortfolioPoint[];
  priceHistory: HoldingPricePoint[];
}) {
  const [gameFilter, setGameFilter] = useState<GameFilter>("all");

  const filteredHoldings = useMemo(
    () => filterHoldingsByGame(holdings, gameFilter),
    [holdings, gameFilter],
  );
  const totals = useMemo(() => summarizeCollection(filteredHoldings), [filteredHoldings]);

  const points = useMemo(() => {
    if (gameFilter === "all") {
      return snapshotPoints;
    }
    if (filteredHoldings.length === 0) {
      return [];
    }
    // Com um único TCG na coleção, o histórico diário já é o desse jogo
    // e inclui alterações de quantidade.
    if (collectionUsesSingleGame(holdings, gameFilter)) {
      return snapshotPoints;
    }
    return reconstructHoldingsHistory(filteredHoldings, priceHistory);
  }, [filteredHoldings, gameFilter, holdings, priceHistory, snapshotPoints]);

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
      <PortfolioOverview totals={totals} points={points} showHeader={false} />
    </div>
  );
}
