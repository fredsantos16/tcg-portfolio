"use client";

import Image from "next/image";
import Link from "next/link";
import { LayoutGrid, List, Plus, ScanLine, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { CardStack } from "@/components/card-stack";
import { PageHeader } from "@/components/page-header";
import { countUniqueCards, summarizeCollection } from "@/lib/collection-summary";
import { formatEurPt } from "@/lib/format";
import { fetchPrintingSearch, type PrintingSearchHit } from "@/lib/search-client";

export type CollectionRow = {
  printingId: string;
  oracleId: string | null;
  name: string;
  setCode: string;
  imgUrl: string | null;
  finish: "normal" | "foil";
  quantity: number;
  eurTrend: number | null;
};

const FINISH_LABELS: Record<"normal" | "foil", string> = {
  normal: "Normal",
  foil: "Foil",
};

export function CollectionManager({ initialRows }: { initialRows: CollectionRow[] }) {
  const [rows, setRows] = useState(initialRows);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PrintingSearchHit[]>([]);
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
  const totals = useMemo(() => summarizeCollection(rows), [rows]);
  const uniqueCards = useMemo(() => countUniqueCards(rows), [rows]);

  useEffect(() => {
    const trimmed = query.trim();
    const seq = ++searchSeq.current;
    setResults([]);
    if (trimmed.length < 2) {
      setSearching(false);
      setSearchHint(
        trimmed.length === 1 ? "Escreve pelo menos 2 caracteres para pesquisar." : null,
      );
      return;
    }
    setSearchHint(null);
    setSearching(true);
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
    card?: PrintingSearchHit,
  ) {
    setNetworkError(null);
    setSaving(true);
    let eurTrend: number | null;
    try {
      const res = await fetch("/api/collection", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ printingId, finish: rowFinish, quantity }),
      });
      if (!res.ok) {
        setNetworkError("Não foi possível atualizar a coleção. Tenta outra vez.");
        return;
      }
      const data = (await res.json()) as { eurTrend: number | null };
      eurTrend = data.eurTrend;
    } catch {
      setNetworkError("Sem ligação. A quantidade anterior foi mantida — tenta outra vez.");
      return;
    } finally {
      setSaving(false);
    }

    setRows((prev) => {
      const idx = prev.findIndex((r) => r.printingId === printingId && r.finish === rowFinish);
      if (quantity <= 0) {
        return prev.filter((_, i) => i !== idx);
      }
      if (idx === -1) {
        if (!card) return prev;
        return [
          ...prev,
          {
            printingId,
            oracleId: card.oracleId,
            finish: rowFinish,
            quantity,
            name: card.name,
            setCode: card.setCode,
            imgUrl: card.imgUrl,
            eurTrend,
          },
        ];
      }
      const copy = [...prev];
      copy[idx] = { ...copy[idx], quantity, eurTrend };
      return copy;
    });

    if (card) {
      setQuery("");
      setResults([]);
    }
  }

  async function addFromSearch(card: PrintingSearchHit) {
    const existing = rows.find((r) => r.printingId === card.id && r.finish === finish);
    await setQuantity(card.id, finish, (existing?.quantity ?? 0) + 1, card);
  }

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader title="A tua coleção" />
      {networkError ? (
        <div
          role="alert"
          className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
        >
          {networkError}
        </div>
      ) : null}

      <section className="summary-teal-band flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        {isEmpty ? (
          <p className="font-hero">Adiciona a tua primeira carta</p>
        ) : (
          <dl
            aria-live="polite"
            className="flex min-w-0 flex-wrap items-start gap-x-8 gap-y-4 lg:gap-x-16"
          >
            <div className="w-full min-w-0 sm:w-auto">
              <dt className="summary-label font-display">Valor estimado</dt>
              <dd className="font-hero mt-1">
                {totals.pricedCount ? formatEurPt(totals.totalEurTrend) : "Sem preço"}
              </dd>
              {totals.pricedCount > 0 && totals.pricedCount < totals.cardCount && (
                <dd className="summary-label mt-1">
                  {totals.pricedCount} de {totals.cardCount} com preço
                </dd>
              )}
            </div>
            <div>
              <dt className="summary-label font-display">Cartas</dt>
              <dd className="font-hero mt-1">{totals.cardCount}</dd>
            </div>
            <div>
              <dt className="summary-label font-display">Únicas</dt>
              <dd className="font-hero mt-1">{uniqueCards}</dd>
            </div>
          </dl>
        )}
        <Link
          href="/scan"
          className="btn-mint inline-flex shrink-0 items-center justify-center gap-2"
        >
          <ScanLine size={18} aria-hidden />
          Scan rápido
        </Link>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-brand-teal">Adicionar carta</h2>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Pesquisar carta</span>
            <Search
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-brand-teal"
              size={21}
              aria-hidden
            />
            <input
              type="search"
              value={query}
              readOnly={saving}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Nome ou código da edição…"
              className="input-field min-h-13 w-full pl-12 shadow-sm"
            />
          </label>
          <div
            className="flex gap-1 self-start rounded-full bg-surface-elevated p-1"
            role="group"
            aria-label="Acabamento"
          >
            {(["normal", "foil"] as const).map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={finish === f}
                onClick={() => setFinish(f)}
                className={`nav-pill min-h-11 px-4 ${
                  finish === f ? "finish-pill-active" : "bg-surface-elevated text-foreground"
                }`}
              >
                {FINISH_LABELS[f]}
              </button>
            ))}
          </div>
        </div>
        {searching ? <p className="text-xs text-muted">A pesquisar…</p> : null}
        {searchHint ? <p className="text-sm text-muted">{searchHint}</p> : null}
        {results.length > 0 ? (
          <ul className="grid max-h-72 gap-2 overflow-y-auto sm:grid-cols-2">
            {results.map((card) => (
              <li key={card.id}>
                <button
                  type="button"
                  disabled={saving}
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
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{card.name}</span>
                    <span className="text-xs text-muted">
                      {card.setCode} · {card.setName}
                    </span>
                  </span>
                  <Plus size={20} className="shrink-0 text-brand-teal" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className="space-y-4">
        {!isEmpty && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-brand-teal">Cartas na coleção</h2>
            <div className="flex gap-1 rounded-full bg-surface-elevated p-1 text-sm">
              <button
                type="button"
                aria-pressed={viewMode === "grid"}
                className={`nav-pill ${viewMode === "grid" ? "bg-surface font-semibold shadow-sm" : "text-muted"}`}
                onClick={() => setViewMode("grid")}
              >
                <LayoutGrid size={16} aria-hidden />
                Grelha
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "list"}
                className={`nav-pill ${viewMode === "list" ? "bg-surface font-semibold shadow-sm" : "text-muted"}`}
                onClick={() => setViewMode("list")}
              >
                <List size={16} aria-hidden /> Lista
              </button>
            </div>
          </div>
        )}

        {isEmpty ? (
          <div className="empty-state-brand px-6 py-9 text-center">
            <CardStack />
            <h2 className="mt-4 text-lg font-bold">As tuas cartas vão aparecer aqui</h2>
            <p className="mx-auto mt-2 max-w-sm text-sm text-muted">
              Pesquisa uma carta pelo nome ou usa o scan para adicionar várias de uma vez.
            </p>
          </div>
        ) : viewMode === "grid" ? (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {sortedRows.map((row) => (
              <li
                key={`${row.printingId}-${row.finish}`}
                className="card flex min-w-0 flex-col gap-2 p-3"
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
                  <p className="line-clamp-2 text-sm font-semibold leading-snug">{row.name}</p>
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
                    disabled={saving}
                    onClick={() => setQuantity(row.printingId, row.finish, row.quantity - 1)}
                  >
                    −
                  </button>
                  <button
                    type="button"
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface text-lg"
                    aria-label={`Mais uma ${row.name}`}
                    disabled={saving}
                    onClick={() => setQuantity(row.printingId, row.finish, row.quantity + 1)}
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
                    disabled={saving}
                    onClick={() => setQuantity(row.printingId, row.finish, row.quantity - 1)}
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
                    disabled={saving}
                    onClick={() => setQuantity(row.printingId, row.finish, row.quantity + 1)}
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
