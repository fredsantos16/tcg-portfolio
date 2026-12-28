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
import type { FinishPriceHistory } from "@/lib/price-history-math";
import { formatChartDatePt, formatEurPt } from "@/lib/format";

const FINISH_LABELS = { normal: "Normal", foil: "Foil" } as const;
const FINISH_STROKE = {
  normal: "var(--chart-line)",
  foil: "var(--brand-tangerine)",
} as const;

type ChartRow = {
  date: string;
  normal?: number;
  foil?: number;
};

function mergeSeries(series: FinishPriceHistory[]): ChartRow[] {
  const byDate = new Map<string, ChartRow>();
  for (const entry of series) {
    for (const point of entry.points) {
      if (point.eurTrend == null) {
        continue;
      }
      const row = byDate.get(point.date) ?? { date: point.date };
      row[entry.finish] = point.eurTrend;
      byDate.set(point.date, row);
    }
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function CardPriceChart({ series }: { series: FinishPriceHistory[] }) {
  const data = mergeSeries(series);
  const finishes = series
    .filter((entry) => entry.points.some((point) => point.eurTrend != null))
    .map((entry) => entry.finish);

  if (data.length === 0) {
    return (
      <p className="text-sm text-muted">
        Ainda não há histórico de preço para esta carta.
      </p>
    );
  }

  const axisStyle = { fill: "var(--chart-axis)", fontSize: 11 };

  return (
    <div className="h-40 w-full min-w-0">
      <p className="sr-only" id="card-price-chart-desc">
        Gráfico do preço desta carta em euros ao longo do tempo.
      </p>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={data}
          margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
          accessibilityLayer
          aria-describedby="card-price-chart-desc"
        >
          <CartesianGrid vertical={false} stroke="var(--border)" strokeOpacity={0.45} />
          <XAxis
            tickLine={false}
            axisLine={false}
            dataKey="date"
            tick={axisStyle}
            tickFormatter={(value: string) => formatChartDatePt(value)}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            tick={axisStyle}
            width={48}
            tickFormatter={(value: number) =>
              new Intl.NumberFormat("pt-PT", {
                notation: "compact",
                maximumFractionDigits: 1,
              }).format(value)
            }
          />
          <Tooltip
            labelFormatter={(label) => `Data: ${formatChartDatePt(String(label))}`}
            formatter={(value, name) => [
              formatEurPt(Number(value ?? 0)),
              FINISH_LABELS[name as keyof typeof FINISH_LABELS] ?? String(name),
            ]}
            contentStyle={{
              background: "var(--chart-tooltip-bg)",
              border: "1px solid var(--chart-tooltip-border)",
              color: "var(--chart-tooltip-fg)",
              borderRadius: "12px",
            }}
            itemStyle={{ color: "var(--chart-tooltip-fg)" }}
          />
          {finishes.map((finish) => (
            <Line
              key={finish}
              type="monotone"
              dataKey={finish}
              name={finish}
              stroke={FINISH_STROKE[finish]}
              strokeWidth={2.5}
              dot={data.length <= 14 ? { r: 3, fill: "var(--surface)", strokeWidth: 2 } : false}
              isAnimationActive={false}
              connectNulls
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
