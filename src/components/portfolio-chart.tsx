"use client";

import {
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export function PortfolioChart({
  points,
}: {
  points: { date: string; totalEurTrend: number }[];
}) {
  if (points.length === 0) {
    return (
      <p className="text-sm text-muted">
        Sem histórico ainda — sincroniza preços e adiciona cartas à coleção.
      </p>
    );
  }

  const data = [...points].reverse();

  const axisStyle = { fill: "var(--chart-axis)", fontSize: 11 };

  return (
    <div className="h-64 w-full rounded-2xl border border-border bg-surface/50 p-2">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          <XAxis dataKey="date" tick={axisStyle} />
          <YAxis tick={axisStyle} width={50} />
          <Tooltip
            contentStyle={{
              background: "var(--chart-tooltip-bg)",
              border: "1px solid var(--chart-tooltip-border)",
              color: "var(--chart-tooltip-fg)",
            }}
          />
          <Line
            type="monotone"
            dataKey="totalEurTrend"
            stroke="var(--chart-line)"
            strokeWidth={2}
            dot={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}