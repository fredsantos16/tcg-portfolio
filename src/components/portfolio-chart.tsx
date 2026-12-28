"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { PortfolioPoint } from "@/lib/collection-summary";
import { formatChartDatePt, formatEurPt } from "@/lib/format";

export function PortfolioChart({
  points,
  seriesLabel = "Valor estimado",
  description = "Gráfico do valor estimado da coleção em euros ao longo do tempo.",
}: {
  points: PortfolioPoint[];
  seriesLabel?: string;
  description?: string;
}) {
  const axisStyle = { fill: "var(--chart-axis)", fontSize: 12 };

  return (
    <div className="h-64 w-full min-w-0 sm:h-72">
      <p className="sr-only" id="portfolio-chart-desc">
        {description}
      </p>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={points}
          margin={{ top: 12, right: 16, left: 0, bottom: 0 }}
          accessibilityLayer
          aria-describedby="portfolio-chart-desc"
        >
          <CartesianGrid vertical={false} stroke="var(--border)" strokeOpacity={0.45} />
          <XAxis
            tickLine={false}
            axisLine={false}
            dataKey="date"
            tick={axisStyle}
            tickFormatter={(v: string) => formatChartDatePt(v)}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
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
            formatter={(value) => [formatEurPt(Number(value ?? 0)), seriesLabel]}
            contentStyle={{
              background: "var(--chart-tooltip-bg)",
              border: "1px solid var(--chart-tooltip-border)",
              color: "var(--chart-tooltip-fg)",
              borderRadius: "12px",
            }}
            itemStyle={{ color: "var(--chart-tooltip-fg)" }}
          />
          <Line
            type="monotone"
            dataKey="totalEurTrend"
            name={seriesLabel}
            stroke="var(--chart-line)"
            strokeWidth={3}
            dot={points.length <= 14 ? { r: 4, fill: "var(--surface)", strokeWidth: 2 } : false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
