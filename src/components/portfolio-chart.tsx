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
        Sem histórico ainda — corre o sync de preços e adiciona cartas.
      </p>
    );
  }

  const data = [...points].reverse();

  return (
    <div className="h-64 w-full rounded-2xl border border-border bg-surface/50 p-2">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          <XAxis dataKey="date" tick={{ fill: "#aeedd5", fontSize: 11 }} />
          <YAxis tick={{ fill: "#aeedd5", fontSize: 11 }} width={50} />
          <Tooltip
            contentStyle={{
              background: "#002d33",
              border: "1px solid #036360",
              color: "#fffbf3",
            }}
          />
          <Line
            type="monotone"
            dataKey="totalEurTrend"
            stroke="#ff7748"
            strokeWidth={2}
            dot={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}