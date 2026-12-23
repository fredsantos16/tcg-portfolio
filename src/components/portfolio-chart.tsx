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
      <p className="text-sm text-zinc-400">
        Sem histórico ainda — corre o sync de preços e adiciona cartas.
      </p>
    );
  }

  const data = [...points].reverse();

  return (
    <div className="h-64 w-full rounded-2xl border border-zinc-800 bg-zinc-900/30 p-2">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          <XAxis dataKey="date" tick={{ fill: "#a1a1aa", fontSize: 11 }} />
          <YAxis tick={{ fill: "#a1a1aa", fontSize: 11 }} width={50} />
          <Tooltip
            contentStyle={{
              background: "#18181b",
              border: "1px solid #3f3f46",
            }}
          />
          <Line
            type="monotone"
            dataKey="totalEurTrend"
            stroke="#8b5cf6"
            strokeWidth={2}
            dot={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}