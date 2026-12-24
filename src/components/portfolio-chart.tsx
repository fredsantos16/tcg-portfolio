"use client";

import {
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatChartDatePt, formatEurPt } from "@/lib/format";

export function PortfolioChart({
  points,
}: {
  points: { date: string; totalEurTrend: number }[];
}) {
  if (points.length === 0) {
    return (
      <div className="empty-state-brand px-5 py-8 text-center">
        <p className="font-display text-brand-teal">Sem histórico ainda</p>
        <p className="mt-2 text-sm text-muted">
          Quando houver cartas na coleção e snapshots diários, o gráfico mostra a
          evolução do valor estimado.
        </p>
      </div>
    );
  }

  const data = [...points].reverse();
  const axisStyle = { fill: "var(--chart-axis)", fontSize: 11 };

  return (
    <div className="h-72 w-full min-w-0 rounded-2xl border border-border bg-surface p-2 shadow-sm">
      <p className="sr-only" id="portfolio-chart-desc">
        Gráfico do valor estimado da coleção em euros ao longo do tempo.
      </p>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={data}
          margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
          accessibilityLayer
          aria-describedby="portfolio-chart-desc"
        >
          <XAxis
            dataKey="date"
            tick={axisStyle}
            tickFormatter={(v: string) => formatChartDatePt(v)}
          />
          <YAxis
            tick={axisStyle}
            width={56}
            tickFormatter={(v: number) =>
              new Intl.NumberFormat("pt-PT", {
                notation: "compact",
                maximumFractionDigits: 1,
              }).format(v)
            }
          />
          <Tooltip
            labelFormatter={(label) => `Data: ${formatChartDatePt(String(label))}`}
            formatter={(value) => [
              formatEurPt(Number(value ?? 0)),
              "Valor estimado",
            ]}
            contentStyle={{
              background: "var(--chart-tooltip-bg)",
              border: "1px solid var(--chart-tooltip-border)",
              color: "var(--chart-tooltip-fg)",
              borderRadius: "12px",
            }}
          />
          <Line
            type="monotone"
            dataKey="totalEurTrend"
            name="Valor estimado"
            stroke="var(--chart-line)"
            strokeWidth={2}
            dot={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}