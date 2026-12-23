"use client";

import Image from "next/image";
import { useMemo, useState } from "react";

export type CollectionRow = {
  printingId: string;
  name: string;
  setCode: string;
  imgUrl: string | null;
  finish: "normal" | "foil";
  quantity: number;
  eurTrend: number | null;
};

type SearchResult = {
  id: string;
  name: string;
  setCode: string;
  setName: string;
  imgUrl: string | null;
};

export function CollectionManager({
  initialRows,
  initialTotalTrend,
}: {
  initialRows: CollectionRow[];
  initialTotalTrend: number;
}) {
  const [rows, setRows] = useState(initialRows);
  const [totalTrend, setTotalTrend] = useState(initialTotalTrend);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [finish, setFinish] = useState<"normal" | "foil">("normal");

  const sortedRows = useMemo(
    () => [...rows].sort((a, b) => a.name.localeCompare(b.name)),
    [rows],
  );

  async function searchCards(value: string) {
    setQuery(value);
    if (value.trim().length < 2) {
      setResults([]);
      return;
    }
    const res = await fetch(`/api/printings/search?q=${encodeURIComponent(value)}`);
    const data = (await res.json()) as { results: SearchResult[] };
    setResults(data.results);
  }

  async function setQuantity(printingId: string, rowFinish: "normal" | "foil", quantity: number) {
    const res = await fetch("/api/collection", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ printingId, finish: rowFinish, quantity }),
    });
    const data = (await res.json()) as {
      totals?: { totalEurTrend: number };
    };

    setRows((prev) => {
      const idx = prev.findIndex(
        (r) => r.printingId === printingId && r.finish === rowFinish,
      );
      if (quantity <= 0) {
        return prev.filter((_, i) => i !== idx);
      }
      if (idx === -1) {
        const meta = results.find((r) => r.id === printingId);
        return [
          ...prev,
          {
            printingId,
            finish: rowFinish,
            quantity,
            name: meta?.name ?? "Carta",
            setCode: meta?.setCode ?? "",
            imgUrl: meta?.imgUrl ?? null,
            eurTrend: null,
          },
        ];
      }
      const copy = [...prev];
      copy[idx] = { ...copy[idx], quantity };
      return copy;
    });

    if (data.totals) {
      setTotalTrend(data.totals.totalEurTrend);
    }
  }

  async function addFromSearch(card: SearchResult) {
    const existing = rows.find(
      (r) => r.printingId === card.id && r.finish === finish,
    );
    await setQuantity(card.id, finish, (existing?.quantity ?? 0) + 1);
    setQuery("");
    setResults([]);
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">
        <p className="text-sm text-zinc-400">Valor estimado (EUR trend)</p>
        <p className="text-3xl font-semibold tabular-nums">
          €{totalTrend.toFixed(2)}
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-medium">Adicionar cartas</h2>
        <div className="flex gap-2 text-sm">
          {(["normal", "foil"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFinish(f)}
              className={`rounded-full px-3 py-1 ${finish === f ? "bg-violet-600" : "bg-zinc-800"}`}
            >
              {f}
            </button>
          ))}
        </div>
        <input
          value={query}
          onChange={(e) => searchCards(e.target.value)}
          placeholder="Pesquisar nome ou set…"
          className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2"
        />
        {results.length > 0 ? (
          <ul className="max-h-64 space-y-2 overflow-y-auto rounded-xl border border-zinc-800 p-2">
            {results.map((card) => (
              <li key={card.id}>
                <button
                  type="button"
                  onClick={() => addFromSearch(card)}
                  className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-zinc-800"
                >
                  {card.imgUrl ? (
                    <Image
                      src={card.imgUrl}
                      alt=""
                      width={40}
                      height={56}
                      className="h-14 w-10 rounded object-cover"
                      unoptimized
                    />
                  ) : (
                    <div className="h-14 w-10 rounded bg-zinc-800" />
                  )}
                  <span>
                    <span className="block font-medium">{card.name}</span>
                    <span className="text-xs text-zinc-400">
                      {card.setCode} · {card.setName}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-medium">A tua coleção</h2>
        {sortedRows.length === 0 ? (
          <p className="text-sm text-zinc-400">Ainda sem cartas — usa a pesquisa acima.</p>
        ) : (
          <ul className="space-y-2">
            {sortedRows.map((row) => (
              <li
                key={`${row.printingId}-${row.finish}`}
                className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900/30 p-3"
              >
                {row.imgUrl ? (
                  <Image
                    src={row.imgUrl}
                    alt=""
                    width={48}
                    height={68}
                    className="h-[68px] w-12 rounded object-cover"
                    unoptimized
                  />
                ) : (
                  <div className="h-[68px] w-12 rounded bg-zinc-800" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{row.name}</p>
                  <p className="text-xs text-zinc-400">
                    {row.setCode} · {row.finish}
                    {row.eurTrend != null
                      ? ` · €${(row.eurTrend * row.quantity).toFixed(2)}`
                      : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    className="h-9 w-9 rounded-lg bg-zinc-800"
                    onClick={() =>
                      setQuantity(row.printingId, row.finish, row.quantity - 1)
                    }
                  >
                    −
                  </button>
                  <span className="w-8 text-center tabular-nums">{row.quantity}</span>
                  <button
                    type="button"
                    className="h-9 w-9 rounded-lg bg-zinc-800"
                    onClick={() =>
                      setQuantity(row.printingId, row.finish, row.quantity + 1)
                    }
                  >
                    +
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}