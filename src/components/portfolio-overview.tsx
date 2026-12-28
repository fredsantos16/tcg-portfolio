"use client";

import Link from "next/link";
import {
  ArrowRight,
  ChartNoAxesCombined,
  TrendingDown,
  TrendingUp,
  Minus,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { PortfolioChart } from "@/components/portfolio-chart";
import {
  portfolioHistory,
  type PortfolioPoint,
  type summarizeCollection,
} from "@/lib/collection-summary";
import type { PerformanceSummary } from "@/lib/collection-performance";
import { formatChartDatePt, formatEurPt } from "@/lib/format";

export type PortfolioChartMode = "value" | "performance";

function signedEur(amount: number): string {
  return `${amount > 0 ? "+" : ""}${formatEurPt(amount)}`;
}

function PercentBadge({ ratio }: { ratio: number }) {
  return (
    <span className="rounded-full bg-brand-aquamarine/50 px-2 py-1 text-sm">
      {ratio.toLocaleString("pt-PT", {
        style: "percent",
        signDisplay: "exceptZero",
        maximumFractionDigits: 2,
      })}
    </span>
  );
}

export function PortfolioOverview({
  totals,
  points,
  performance,
  performancePoints,
  chartMode,
  onChartModeChange,
  showHeader = true,
}: {
  totals: ReturnType<typeof summarizeCollection>;
  points: PortfolioPoint[];
  performance: PerformanceSummary;
  performancePoints: PortfolioPoint[];
  chartMode: PortfolioChartMode;
  onChartModeChange: (mode: PortfolioChartMode) => void;
  showHeader?: boolean;
}) {
  const { cardCount, pricedCount, lowCount, totalEurLow, totalEurTrend } = totals;
  const { history, change } = portfolioHistory(points);
  const empty = cardCount === 0;
  const Trend = !change?.amount ? Minus : change.amount > 0 ? TrendingUp : TrendingDown;
  const PerfTrend =
    performance.gainEur === 0 ? Minus : performance.gainEur > 0 ? TrendingUp : TrendingDown;
  const chartPoints = chartMode === "value" ? history : performancePoints;
  const chartReady = chartPoints.length >= 2;

  return (
    <div className="min-w-0 space-y-6">
      {showHeader ? (
        <PageHeader
          title="Valor da coleção"
          subtitle="Estimativa em euros com base nos preços de tendência da Cardmarket. Não é atualizada em tempo real."
        />
      ) : null}
      <section className="summary-teal-band flex flex-wrap items-center justify-between gap-5">
        <div className="min-w-0">
          <h2 className="summary-label font-display">Total estimado</h2>
          <p className="font-hero mt-1">
            {empty
              ? "Coleção vazia"
              : pricedCount
                ? formatEurPt(totalEurTrend)
                : "Preços indisponíveis"}
          </p>
          <p className="summary-label mt-2">
            {empty ? (
              "Adiciona cartas para descobrir quanto vale a tua coleção."
            ) : (
              <>
                {cardCount === 1 ? "1 carta" : `${cardCount} cartas`}
                {pricedCount < cardCount && ` · ${pricedCount} com preço`}
                {lowCount === cardCount && ` · Mínimo estimado: ${formatEurPt(totalEurLow)}`}
              </>
            )}
          </p>
        </div>
        {empty && (
          <Link href="/collection" className="btn-mint inline-flex items-center gap-2">
            Ir para a coleção <ArrowRight size={18} aria-hidden />
          </Link>
        )}
      </section>

      {!empty && (
        <section className="grid gap-3 sm:grid-cols-2">
          <div className="card min-w-0 space-y-2">
            <h2 className="font-display text-brand-teal">Variação do valor</h2>
            {change ? (
              <>
                <p className="inline-flex flex-wrap items-center gap-2 font-bold tabular-nums">
                  <Trend aria-hidden size={20} />
                  {signedEur(change.amount)}
                  <PercentBadge ratio={change.ratio} />
                </p>
                <p className="text-sm text-muted">
                  De {formatChartDatePt(change.from)} a {formatChartDatePt(change.to)}. Inclui
                  cartas que entraram ou saíram.
                </p>
              </>
            ) : (
              <p className="text-sm text-muted">
                A variação aparece quando houver valor em dois dias diferentes.
              </p>
            )}
          </div>
          <div className="card min-w-0 space-y-2">
            <h2 className="font-display text-brand-teal">Desempenho</h2>
            {performance.pricedCopies > 0 && performance.ratio != null ? (
              <>
                <p className="inline-flex flex-wrap items-center gap-2 font-bold tabular-nums">
                  <PerfTrend aria-hidden size={20} />
                  {signedEur(performance.gainEur)}
                  <PercentBadge ratio={performance.ratio} />
                </p>
                <p className="text-sm text-muted">
                  Trend de hoje face ao trend do dia em que cada cópia entrou. Entrada{" "}
                  {formatEurPt(performance.basisEur)}.
                  {performance.pricedCopies < performance.copies
                    ? ` ${performance.pricedCopies} de ${performance.copies} cópias com preço.`
                    : ""}
                </p>
              </>
            ) : (
              <p className="text-sm text-muted">
                O desempenho aparece quando as cópias tiverem preço de entrada e preço actual.
              </p>
            )}
          </div>
        </section>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-brand-teal">Histórico</h2>
          <div
            className="inline-flex max-w-full flex-wrap gap-1 rounded-full bg-surface-elevated p-1"
            role="group"
            aria-label="Escolher gráfico de valor ou de desempenho"
          >
            <button
              type="button"
              aria-pressed={chartMode === "value"}
              onClick={() => onChartModeChange("value")}
              className={`nav-pill min-h-11 px-4 ${
                chartMode === "value" ? "nav-pill-active" : "bg-transparent"
              }`}
            >
              Valor
            </button>
            <button
              type="button"
              aria-pressed={chartMode === "performance"}
              onClick={() => onChartModeChange("performance")}
              className={`nav-pill min-h-11 px-4 ${
                chartMode === "performance" ? "nav-pill-active" : "bg-transparent"
              }`}
            >
              Desempenho
            </button>
          </div>
        </div>
        {chartReady ? (
          <div className="card min-w-0 space-y-5 sm:p-6">
            <PortfolioChart
              points={chartPoints}
              seriesLabel={chartMode === "value" ? "Valor estimado" : "Desempenho"}
              description={
                chartMode === "value"
                  ? "Gráfico do valor estimado da coleção em euros ao longo do tempo."
                  : "Gráfico do desempenho da coleção em euros, face ao preço de entrada de cada cópia."
              }
            />
          </div>
        ) : (
          <div className="empty-state-brand px-5 py-10 text-center">
            <ChartNoAxesCombined
              size={36}
              className="mx-auto mb-3 text-brand-teal"
              aria-hidden
            />
            <p className="font-semibold">
              {chartMode === "value"
                ? history.length
                  ? "Primeiro valor registado"
                  : "Ainda sem histórico"
                : performancePoints.length
                  ? "Primeiro dia de desempenho"
                  : "Ainda sem desempenho"}
            </p>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted">
              {chartMode === "value"
                ? history.length
                  ? "No próximo registo diário já podes acompanhar a evolução da coleção."
                  : "O gráfico aparece quando houver valores para comparar em dias diferentes."
                : "O gráfico de desempenho aparece quando houver preços em dois dias depois do preço de entrada."}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
