"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { formatEurPt } from "@/lib/format";
import { fetchPrintingSearch } from "@/lib/search-client";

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
  const [searchHint, setSearchHint] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const searchSeq = useRef(0);

  const sortedRows = useMemo(
    () => [...rows].sort((a, b) => a.name.localeCompare(b.name)),
    [rows],
  );

  const isEmpty = sortedRows.length === 0;

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearching(false);
      setSearchHint(
        trimmed.length === 1
          ? "Escreve pelo menos 2 caracteres para pesquisar."
          : null,
      );
      return;
    }
    setSearchHint(null);
    setSearching(true);
    const seq = ++searchSeq.current;
    const handle = window.setTimeout(async () => {
      const hits = await fetchPrintingSearch(trimmed);
      if (seq !== searchSeq.current) {
        return;
      }
      setResults(hits);
      setSearching(false);
      if (hits.length === 0) {
        setSearchHint("Nenhuma carta encontrada — tenta outro nome ou edição.");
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
    let res: Response;
    try {
      res = await fetch("/api/collection", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ printingId, finish: rowFinish, quantity }),
      });
    } catch {
      setNetworkError(
        "Sem ligação. A quantidade anterior foi mantida — tenta outra vez.",
      );
      return;
    }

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
    <div className="min-w-0 space-y-8">
      {networkError ? (
        <div
          role="alert"
          className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
        >
          {networkError}
        </div>
      ) : null}

      <section className="summary-teal-band flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="summary-label font-display">A tua coleção</p>
          <p className="font-hero mt-1 text-3xl text-brand-off-white sm:text-4xl">
            {isEmpty ? "Adiciona a tua primeira carta" : formatEurPt(totalTrend)}
          </p>
          {!isEmpty ? (
            <p className="summary-label mt-1">Estimativa EUR (trend Cardmarket)</p>
          ) : null}
        </div>
        <Link href="/scan" className="btn-mint shrink-0 text-center">
          Scan rápido
        </Link>
      </section>

      <section className="card space-y-4">
        <h2 className="font-display text-brand-teal">Adicionar carta</h2>
        <div className="flex flex-wrap gap-2">
          {(["normal", "foil"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFinish(f)}
              className={`nav-pill min-h-11 px-4 ${
                finish === f
                  ? "finish-pill-active"
                  : "bg-surface-elevated text-foreground"
              }`}
            >
              {FINISH_LABELS[f]}
            </button>
          ))}
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="field-label">Pesquisar carta</span>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nome ou código da edição…"
            className="input-field w-full min-w-0"
          />
        </label>
        {searching ? (
          <p className="text-xs text-muted">A pesquisar…</p>
        ) : null}
        {searchHint ? (
          <p className="text-sm text-muted">{searchHint}</p>
        ) : null}
        {results.length > 0 ? (
          <ul className="grid max-h-72 gap-2 overflow-y-auto sm:grid-cols-2">
            {results.map((card) => (
              <li key={card.id}>
                <button
                  type="button"
                  onClick={() => addFromSearch(card)}
                  className="flex w-full items-center gap-3 rounded-xl border border-border bg-surface-elevated/60 px-2 py-2 text-left transition-colors hover:border-brand-teal/30 hover:bg-surface"
                >
                  {card.imgUrl ? (
                    <Image
                      src={card.imgUrl}
                      alt=""
                      width={44}
                      height={62}
                      className="h-[62px] w-11 rounded-md object-cover shadow-sm"
                      unoptimized
                    />
                  ) : (
                    <div className="h-[62px] w-11 rounded-md bg-surface-elevated" />
                  )}
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{card.name}</span>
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

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-brand-teal">Cartas na coleção</h2>
          {!isEmpty ? (
            <div className="flex gap-1 rounded-full bg-surface-elevated p-1 text-xs">
              <button
                type="button"
                className={`rounded-full px-3 py-1.5 ${viewMode === "grid" ? "bg-surface font-semibold shadow-sm" : "text-muted"}`}
                onClick={() => setViewMode("grid")}
              >
                Grelha
              </button>
              <button
                type="button"
                className={`rounded-full px-3 py-1.5 ${viewMode === "list" ? "bg-surface font-semibold shadow-sm" : "text-muted"}`}
                onClick={() => setViewMode("list")}
              >
                Lista
              </button>
            </div>
          ) : null}
        </div>

        {isEmpty ? (
          <div className="empty-state-brand flex flex-col items-center gap-4 px-6 py-12 text-center">
            <BrandLogo variant="mark" color="dark" className="h-10 w-auto opacity-80" />
            <div>
              <p className="font-display text-brand-teal">Ainda sem cartas</p>
              <p className="mt-2 max-w-sm text-sm text-muted">
                Pesquisa acima ou usa o scan para adicionar várias de uma vez. As
                imagens das cartas aparecem aqui em grelha.
              </p>
            </div>
            <Link href="/scan" className="btn-mint">
              Abrir scan
            </Link>
          </div>
        ) : viewMode === "grid" ? (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {sortedRows.map((row) => (
              <li
                key={`${row.printingId}-${row.finish}`}
                className="card flex flex-col gap-2 p-3"
              >
                <div className="relative aspect-[5/7] w-full overflow-hidden rounded-lg bg-surface-elevated shadow-sm">
                  {row.imgUrl ? (
                    <Image
                      src={row.imgUrl}
                      alt=""
                      fill
                      className="object-cover"
                      sizes="(max-width:640px) 45vw, 180px"
                      unoptimized
                    />
                  ) : null}
                  <span className="absolute right-1 top-1 rounded-full bg-brand-dark-teal/85 px-2 py-0.5 text-xs font-semibold text-brand-off-white">
                    ×{row.quantity}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm font-semibold leading-snug">
                    {row.name}
                  </p>
                  <p className="text-xs text-muted">
                    {row.setCode} · {FINISH_LABELS[row.finish]}
                  </p>
                  {row.eurTrend != null ? (
                    <p className="mt-1 text-xs font-medium text-brand-teal">
                      {formatEurPt(row.eurTrend * row.quantity)}
                    </p>
                  ) : null}
                </div>
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface text-lg"
                    aria-label={`Menos uma ${row.name}`}
                    onClick={() =>
                      setQuantity(row.printingId, row.finish, row.quantity - 1)
                    }
                  >
                    −
                  </button>
                  <button
                    type="button"
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface text-lg"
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
        ) : (
          <ul className="space-y-2">
            {sortedRows.map((row) => (
              <li
                key={`${row.printingId}-${row.finish}`}
                className="card flex items-center gap-3 p-3"
              >
                {row.imgUrl ? (
                  <Image
                    src={row.imgUrl}
                    alt=""
                    width={48}
                    height={68}
                    className="h-[68px] w-12 rounded-md object-cover shadow-sm"
                    unoptimized
                  />
                ) : (
                  <div className="h-[68px] w-12 rounded-md bg-surface-elevated" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{row.name}</p>
                  <p className="text-xs text-muted">
                    {row.setCode} · {FINISH_LABELS[row.finish]}
                    {row.eurTrend != null
                      ? ` · ${formatEurPt(row.eurTrend * row.quantity)}`
                      : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface text-lg"
                    aria-label={`Menos uma ${row.name}`}
                    onClick={() =>
                      setQuantity(row.printingId, row.finish, row.quantity - 1)
                    }
                  >
                    −
                  </button>
                  <span className="w-8 text-center tabular-nums font-medium">
                    {row.quantity}
                  </span>
                  <button
                    type="button"
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface text-lg"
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