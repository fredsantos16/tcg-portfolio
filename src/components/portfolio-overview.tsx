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
import { formatChartDatePt, formatEurPt } from "@/lib/format";

export function PortfolioOverview({
  totals,
  points,
  showHeader = true,
}: {
  totals: ReturnType<typeof summarizeCollection>;
  points: PortfolioPoint[];
  showHeader?: boolean;
}) {
  const { cardCount, pricedCount, lowCount, totalEurLow, totalEurTrend } = totals;
  const { history, change } = portfolioHistory(points);
  const empty = cardCount === 0;
  const Trend = !change?.amount ? Minus : change.amount > 0 ? TrendingUp : TrendingDown;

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

      <section className="space-y-3">
        <h2 className="font-display text-brand-teal">Histórico</h2>
        {history.length >= 2 ? (
          <div className="card min-w-0 space-y-5 sm:p-6">
            {change && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <p className="inline-flex items-center gap-2 font-bold tabular-nums">
                  <Trend aria-hidden size={20} />
                  {change.amount > 0 ? "+" : ""}
                  {formatEurPt(change.amount)}
                  <span className="rounded-full bg-brand-aquamarine/50 px-2 py-1 text-sm">
                    {change.ratio.toLocaleString("pt-PT", {
                      style: "percent",
                      signDisplay: "exceptZero",
                      maximumFractionDigits: 2,
                    })}
                  </span>
                </p>
                <p className="text-sm text-muted">
                  Variação de {formatChartDatePt(change.from)} a {formatChartDatePt(change.to)}
                </p>
              </div>
            )}
            <PortfolioChart points={history} />
          </div>
        ) : (
          <div className="empty-state-brand px-5 py-10 text-center">
            <ChartNoAxesCombined
              size={36}
              className="mx-auto mb-3 text-brand-teal"
              aria-hidden
            />
            <p className="font-semibold">
              {history.length ? "Primeiro valor registado" : "Ainda sem histórico"}
            </p>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted">
              {history.length
                ? "No próximo registo diário já podes acompanhar a evolução da coleção."
                : "O gráfico aparece quando houver valores para comparar em dias diferentes."}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
