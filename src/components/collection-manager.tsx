"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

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

const FINISH_LABELS: Record<"normal" | "foil", string> = {
  normal: "Normal",
  foil: "Foil",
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
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);

  const sortedRows = useMemo(
    () => [...rows].sort((a, b) => a.name.localeCompare(b.name)),
    [rows],
  );

  useEffect(() => {
    if (query.trim().length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const handle = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/printings/search?q=${encodeURIComponent(query)}`,
        );
        const data = (await res.json()) as { results: SearchResult[] };
        setResults(data.results);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => window.clearTimeout(handle);
  }, [query]);

  async function setQuantity(
    printingId: string,
    rowFinish: "normal" | "foil",
    quantity: number,
  ) {
    setNetworkError(null);
    const res = await fetch("/api/collection", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ printingId, finish: rowFinish, quantity }),
    });

    if (!res.ok) {
      setNetworkError(
        "Não foi possível atualizar a coleção. Verifica a ligação e tenta outra vez.",
      );
      return;
    }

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
      {networkError ? (
        <div
          role="alert"
          className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger"
        >
          {networkError}
        </div>
      ) : null}

      <section className="rounded-2xl border border-border bg-surface/80 p-4">
        <p className="text-sm text-muted">Valor estimado (EUR trend)</p>
        <p className="text-3xl font-semibold tabular-nums">
          €{totalTrend.toFixed(2)}
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg">Adicionar cartas</h2>
        <div className="flex gap-2 text-sm">
          {(["normal", "foil"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFinish(f)}
              className={`nav-pill min-h-11 px-4 ${finish === f ? "bg-primary text-brand-off-white" : "bg-surface-elevated"}`}
            >
              {FINISH_LABELS[f]}
            </button>
          ))}
        </div>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Pesquisar nome ou set…"
          className="input-field w-full"
        />
        {searching ? (
          <p className="text-xs text-muted">A pesquisar…</p>
        ) : null}
        {results.length > 0 ? (
          <ul className="max-h-64 space-y-2 overflow-y-auto rounded-xl border border-border p-2">
            {results.map((card) => (
              <li key={card.id}>
                <button
                  type="button"
                  onClick={() => addFromSearch(card)}
                  className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-surface-elevated"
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
                    <div className="h-14 w-10 rounded bg-surface-elevated" />
                  )}
                  <span>
                    <span className="block font-medium">{card.name}</span>
                    <span className="text-xs text-muted">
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
        <h2 className="font-display text-lg">A tua coleção</h2>
        {sortedRows.length === 0 ? (
          <div className="card-muted space-y-3 p-6 text-center">
            <p className="text-sm text-muted">
              Ainda sem cartas — pesquisa acima ou usa o scan para adicionar
              várias de uma vez.
            </p>
            <Link href="/scan" className="btn-primary inline-block text-sm">
              Ir para o scan
            </Link>
          </div>
        ) : (
          <ul className="space-y-2">
            {sortedRows.map((row) => (
              <li
                key={`${row.printingId}-${row.finish}`}
                className="flex items-center gap-3 rounded-xl border border-border bg-surface/40 p-3"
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
                  <div className="h-[68px] w-12 rounded bg-surface-elevated" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{row.name}</p>
                  <p className="text-xs text-muted">
                    {row.setCode} · {FINISH_LABELS[row.finish]}
                    {row.eurTrend != null
                      ? ` · €${(row.eurTrend * row.quantity).toFixed(2)}`
                      : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    className="flex h-11 w-11 items-center justify-center rounded-lg bg-surface-elevated text-lg"
                    aria-label={`Menos uma ${row.name}`}
                    onClick={() =>
                      setQuantity(row.printingId, row.finish, row.quantity - 1)
                    }
                  >
                    −
                  </button>
                  <span className="w-8 text-center tabular-nums">{row.quantity}</span>
                  <button
                    type="button"
                    className="flex h-11 w-11 items-center justify-center rounded-lg bg-surface-elevated text-lg"
                    aria-label={`Mais uma ${row.name}`}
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