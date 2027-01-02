"use client";

import Link from "next/link";
import { Heart, LayoutGrid, List, Plus, ScanLine, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { CardArtImage } from "@/components/card-art-image";
import { CardStack } from "@/components/card-stack";
import { CollectionCardDetail } from "@/components/collection-card-detail";
import { CollectionFilterControls } from "@/components/collection-filter-controls";
import { CollectionTilePerformance } from "@/components/collection-tile-performance";
import { FinishPickerDialog } from "@/components/finish-picker-dialog";
import { PageHeader } from "@/components/page-header";
import { TcgFilter } from "@/components/tcg-filter";
import {
  COLLECTION_ADD_QUANTITY_MAX,
  COLLECTION_ADD_QUANTITY_MIN,
  clampCollectionAddQuantity,
  collectionSearchClearVisible,
  collectionSetOptions,
  filterCollectionHoldings,
  nextQuantityAfterCollectionAdd,
  sortCollectionGroups,
  type CollectionSetFilterValue,
  type CollectionTypeFilterValue,
} from "@/lib/collection-filters";
import {
  defaultFinishForGroup,
  displayUnitEurTrend,
  filterHoldingsByGame,
  finishesForStepper,
  groupCollectionRows,
  quantityForFinish,
  stepperNeedsFinishChoice,
  type CollectionGroup,
  type CollectionHolding,
} from "@/lib/collection-groups";
import {
  filterEventsByGame,
  replayOpenLots,
  tileUnitPerformance,
  type HoldingEvent,
  type TileUnitPerformance,
} from "@/lib/collection-performance";
import { countUniqueCards, summarizeCollection } from "@/lib/collection-summary";
import { formatEurPt } from "@/lib/format";
import type { GameFilter, GameSlug } from "@/lib/games";
import {
  defaultFinishFor,
  type CardFinishOption,
} from "@/lib/printings/available-finishes";
import { catalogSearchInputProps } from "@/lib/printings/catalog-search-input";
import { searchSuggestionDetail } from "@/lib/printings/search-collector-label";
import {
  fetchPrintingFinishes,
  fetchPrintingSearch,
  type PrintingSearchHit,
} from "@/lib/search-client";

export type CollectionRow = CollectionHolding;

const FINISH_LABELS: Record<CardFinishOption, string> = {
  normal: "Normal",
  foil: "Foil",
};

type FinishPrompt = {
  group: CollectionGroup;
  direction: "increment" | "decrement";
};

type SearchFinishPrompt = {
  card: PrintingSearchHit;
  finishes: CardFinishOption[];
  quantity: number;
};

export function CollectionManager({
  initialRows,
  initialHoldingEvents,
}: {
  initialRows: CollectionRow[];
  initialHoldingEvents: HoldingEvent[];
}) {
  const [rows, setRows] = useState(initialRows);
  const [holdingEvents, setHoldingEvents] = useState(initialHoldingEvents);
  const [saving, setSaving] = useState(false);
  const [collectionQuery, setCollectionQuery] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [catalogQuery, setCatalogQuery] = useState("");
  const [addQuantity, setAddQuantity] = useState(COLLECTION_ADD_QUANTITY_MIN);
  const [results, setResults] = useState<PrintingSearchHit[]>([]);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchHint, setSearchHint] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [gameFilter, setGameFilter] = useState<GameFilter>("all");
  const [setFilter, setSetFilter] = useState<CollectionSetFilterValue>("all");
  const [typeFilter, setTypeFilter] = useState<CollectionTypeFilterValue>("all");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [finishPrompt, setFinishPrompt] = useState<FinishPrompt | null>(null);
  const [searchFinishPrompt, setSearchFinishPrompt] = useState<SearchFinishPrompt | null>(
    null,
  );
  const searchSeq = useRef(0);
  const addQuantityRef = useRef(addQuantity);
  addQuantityRef.current = addQuantity;

  const gameRows = useMemo(
    () => filterHoldingsByGame(rows, gameFilter),
    [rows, gameFilter],
  );
  const setOptions = useMemo(() => collectionSetOptions(gameRows), [gameRows]);
  const filteredRows = useMemo(
    () =>
      filterCollectionHoldings(gameRows, {
        query: collectionQuery,
        setCode: setFilter,
        type: typeFilter,
      }),
    [gameRows, collectionQuery, setFilter, typeFilter],
  );
  const groups = useMemo(
    () => sortCollectionGroups(groupCollectionRows(filteredRows), setFilter),
    [filteredRows, setFilter],
  );
  const detailGroup =
    groupCollectionRows(gameRows).find((group) => group.printingId === detailId) ??
    groups.find((group) => group.printingId === detailId) ??
    null;

  const isEmpty = rows.length === 0;
  const gameEmpty = !isEmpty && gameRows.length === 0;
  const filterEmpty = !isEmpty && !gameEmpty && groups.length === 0;
  const totals = useMemo(() => summarizeCollection(gameRows), [gameRows]);
  const uniqueCards = useMemo(() => countUniqueCards(gameRows), [gameRows]);
  const openLots = useMemo(
    () => replayOpenLots(filterEventsByGame(holdingEvents, gameFilter)),
    [holdingEvents, gameFilter],
  );
  const performanceByPrinting = useMemo(() => {
    const prices = new Map(
      gameRows.map((row) => [`${row.printingId}:${row.finish}`, row.eurTrend]),
    );
    const currentTrend = (printingId: string, finish: CollectionHolding["finish"]) =>
      prices.get(`${printingId}:${finish}`) ?? prices.get(`${printingId}:normal`) ?? null;
    const next = new Map<string, TileUnitPerformance | null>();
    for (const group of groups) {
      next.set(group.printingId, tileUnitPerformance(openLots, group.printingId, currentTrend));
    }
    return next;
  }, [gameRows, groups, openLots]);
  const detailPerformance = detailGroup
    ? (performanceByPrinting.get(detailGroup.printingId) ??
      tileUnitPerformance(
        openLots,
        detailGroup.printingId,
        (printingId, finish) =>
          gameRows.find((row) => row.printingId === printingId && row.finish === finish)
            ?.eurTrend ??
          gameRows.find((row) => row.printingId === printingId)?.eurTrend ??
          null,
      ))
    : null;

  const visibleResults = useMemo(() => {
    if (gameFilter === "all") {
      return results;
    }
    return results.filter((card) => card.game === gameFilter);
  }, [results, gameFilter]);

  useEffect(() => {
    if (setFilter === "all") {
      return;
    }
    if (!setOptions.some((option) => option.setCode === setFilter)) {
      setSetFilter("all");
    }
  }, [setFilter, setOptions]);

  useEffect(() => {
    if (!addOpen) {
      setSearching(false);
      setSearchHint(null);
      setResults([]);
      return;
    }
    const trimmed = catalogQuery.trim();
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
  }, [addOpen, catalogQuery]);

  async function setQuantity(
    printingId: string,
    rowFinish: CardFinishOption,
    quantity: number,
    card?: PrintingSearchHit,
    availableFinishes?: CardFinishOption[],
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
        return false;
      }
      const data = (await res.json()) as {
        eurTrend: number | null;
        holdingEvents?: HoldingEvent[];
      };
      eurTrend = data.eurTrend;
      if (Array.isArray(data.holdingEvents)) {
        setHoldingEvents(data.holdingEvents);
      }
    } catch {
      setNetworkError("Sem ligação. A quantidade anterior foi mantida — tenta outra vez.");
      return false;
    } finally {
      setSaving(false);
    }

    setRows((prev) => {
      const idx = prev.findIndex((r) => r.printingId === printingId && r.finish === rowFinish);
      const source = prev.find((r) => r.printingId === printingId);
      if (quantity <= 0) {
        return prev.filter((_, i) => i !== idx);
      }
      if (idx === -1) {
        if (!card && !source) return prev;
        return [
          ...prev,
          {
            printingId,
            oracleId: card?.oracleId ?? source?.oracleId ?? null,
            game: (card?.game ?? source?.game ?? "riftbound") as GameSlug,
            finish: rowFinish,
            quantity,
            name: card?.name ?? source?.name ?? "",
            setCode: card?.setCode ?? source?.setCode ?? "",
            setName: card?.setName ?? source?.setName ?? "",
            imgUrl: card?.imgUrl ?? source?.imgUrl ?? null,
            cardType: card?.cardType ?? source?.cardType ?? null,
            collectorNumber: card?.collectorNumber ?? source?.collectorNumber ?? null,
            riftboundId: card?.riftboundId ?? source?.riftboundId ?? null,
            rarity: card?.rarity ?? source?.rarity ?? null,
            eurTrend,
            availableFinishes:
              availableFinishes ??
              source?.availableFinishes ??
              card?.catalogFinishes ??
              [rowFinish],
          },
        ];
      }
      const copy = [...prev];
      copy[idx] = { ...copy[idx], quantity, eurTrend };
      return copy;
    });

    if (card) {
      setCatalogQuery("");
      setResults([]);
      setAddQuantity(COLLECTION_ADD_QUANTITY_MIN);
    }
    return true;
  }

  async function resolveSearchFinishes(card: PrintingSearchHit): Promise<CardFinishOption[]> {
    if (card.catalogFinishes?.length) {
      return card.catalogFinishes;
    }
    const fetched = await fetchPrintingFinishes([card.id]);
    return fetched[card.id]?.length ? fetched[card.id]! : ["normal"];
  }

  async function addFromSearch(card: PrintingSearchHit) {
    const quantity = clampCollectionAddQuantity(addQuantityRef.current);
    const finishes = await resolveSearchFinishes(card);
    if (finishes.length > 1) {
      setSearchFinishPrompt({ card, finishes, quantity });
      return;
    }
    const finish = defaultFinishFor(finishes);
    const existing = rows.find((r) => r.printingId === card.id && r.finish === finish);
    await setQuantity(
      card.id,
      finish,
      nextQuantityAfterCollectionAdd(existing?.quantity ?? 0, quantity),
      card,
      finishes,
    );
  }

  async function applyStepper(
    group: CollectionGroup,
    direction: "increment" | "decrement",
    finish?: CardFinishOption,
  ) {
    const chosen = finish ?? defaultFinishForGroup(group);
    const current = quantityForFinish(group, chosen);
    const next = direction === "increment" ? current + 1 : current - 1;
    await setQuantity(group.printingId, chosen, next);
  }

  function requestStepper(group: CollectionGroup, direction: "increment" | "decrement") {
    if (direction === "decrement" && group.totalQuantity <= 0) {
      return;
    }
    if (stepperNeedsFinishChoice(group, direction)) {
      setFinishPrompt({ group, direction });
      return;
    }
    void applyStepper(group, direction);
  }

  function finishSummary(group: CollectionGroup): string {
    if (group.copies.length === 1) {
      return FINISH_LABELS[group.copies[0]!.finish];
    }
    return group.copies
      .map((copy) => `${copy.quantity} ${FINISH_LABELS[copy.finish].toLowerCase()}`)
      .join(" · ");
  }

  function changeAddQuantity(next: number) {
    setAddQuantity(clampCollectionAddQuantity(next));
  }

  const filtersActive =
    collectionQuery.trim().length > 0 || setFilter !== "all" || typeFilter !== "all";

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

      <TcgFilter
        value={gameFilter}
        onChange={setGameFilter}
        label="Filtrar coleção por TCG"
      />

      <section className="summary-teal-band relative flex flex-col gap-5 pr-14 sm:flex-row sm:items-center sm:justify-between sm:pr-[clamp(1.25rem,3vw,1.75rem)]">
        <Link
          href="/wishlist"
          className="wishlist-heart-link absolute right-4 top-4 flex size-11 items-center justify-center rounded-full transition-colors"
          aria-label="Abrir Wishlist"
        >
          <Heart size={22} aria-hidden className="fill-current" />
        </Link>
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
                {totals.cardCount === 0
                  ? "Sem cartas"
                  : totals.pricedCount
                    ? formatEurPt(totals.totalEurTrend)
                    : "Sem preço"}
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
        <div className="flex shrink-0 flex-col gap-2 sm:items-end sm:pt-12">
          <Link
            href="/deck"
            className="btn-mint inline-flex items-center justify-center gap-2"
          >
            Verificar decklist
          </Link>
          <Link
            href="/scan"
            className="btn-mint inline-flex items-center justify-center gap-2"
          >
            <ScanLine size={18} aria-hidden />
            Scan rápido
          </Link>
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-brand-teal">Adicionar carta</h2>
          <button
            type="button"
            className="btn-primary inline-flex items-center justify-center gap-2"
            aria-expanded={addOpen}
            aria-controls="adicionar-carta-painel"
            onClick={() => {
              setAddOpen((open) => !open);
              if (addOpen) {
                setCatalogQuery("");
                setResults([]);
                setSearchHint(null);
                setAddQuantity(COLLECTION_ADD_QUANTITY_MIN);
              }
            }}
          >
            <Plus size={18} aria-hidden />
            {addOpen ? "Fechar" : "Adicionar carta"}
          </button>
        </div>
        {addOpen ? (
          <div id="adicionar-carta-painel" className="card space-y-3 p-4">
            <label className="relative block min-w-0">
              <span className="sr-only">Pesquisar carta no catálogo</span>
              <Search
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-brand-teal"
                size={21}
                aria-hidden
              />
              <input
                type="search"
                value={catalogQuery}
                readOnly={saving}
                onChange={(e) => setCatalogQuery(e.target.value)}
                placeholder="Nome ou código da edição…"
                className="input-field min-h-13 w-full pl-12 shadow-sm"
                {...catalogSearchInputProps}
              />
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <span className="field-label" id="adicionar-quantidade-label">
                Quantidade
              </span>
              <div
                className="flex items-center gap-2"
                role="group"
                aria-labelledby="adicionar-quantidade-label"
              >
                <button
                  type="button"
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface text-lg"
                  aria-label="Menos uma cópia a adicionar"
                  disabled={saving || addQuantity <= COLLECTION_ADD_QUANTITY_MIN}
                  onClick={() => changeAddQuantity(addQuantity - 1)}
                >
                  −
                </button>
                <input
                  type="number"
                  inputMode="numeric"
                  min={COLLECTION_ADD_QUANTITY_MIN}
                  max={COLLECTION_ADD_QUANTITY_MAX}
                  value={addQuantity}
                  disabled={saving}
                  aria-label="Quantidade a adicionar"
                  className="input-field w-16 text-center tabular-nums"
                  onChange={(event) => {
                    const parsed = Number(event.target.value);
                    if (event.target.value.trim() === "") {
                      return;
                    }
                    changeAddQuantity(parsed);
                  }}
                  onBlur={() => changeAddQuantity(addQuantity)}
                />
                <button
                  type="button"
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface text-lg"
                  aria-label="Mais uma cópia a adicionar"
                  disabled={saving || addQuantity >= COLLECTION_ADD_QUANTITY_MAX}
                  onClick={() => changeAddQuantity(addQuantity + 1)}
                >
                  +
                </button>
              </div>
              <p className="text-sm text-muted">
                Deixa 1 para adicionar com um toque.
              </p>
            </div>
            {searching ? <p className="text-xs text-muted">A pesquisar…</p> : null}
            {searchHint ? <p className="text-sm text-muted">{searchHint}</p> : null}
            {!searching && results.length > 0 && visibleResults.length === 0 ? (
              <p className="text-sm text-muted">
                Nenhuma carta deste TCG corresponde à pesquisa.
              </p>
            ) : null}
            {visibleResults.length > 0 ? (
              <ul className="grid max-h-72 gap-2 overflow-y-auto sm:grid-cols-2">
                {visibleResults.map((card) => (
                  <li key={card.id}>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => addFromSearch(card)}
                      className="flex w-full items-center gap-3 rounded-xl border border-border bg-surface-elevated/60 px-2 py-2 text-left transition-colors hover:border-brand-teal/30 hover:bg-surface"
                    >
                      {card.imgUrl ? (
                        <CardArtImage
                          src={card.imgUrl}
                          alt=""
                          cardType={card.cardType}
                          width={44}
                          height={62}
                          className="h-[62px] w-11 rounded-md shadow-sm"
                        />
                      ) : (
                        <div className="h-[62px] w-11 rounded-md bg-surface-elevated" />
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{card.name}</span>
                        <span className="text-xs text-muted">
                          {searchSuggestionDetail(card)}
                        </span>
                      </span>
                      <Plus size={20} className="shrink-0 text-brand-teal" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : (
          <p className="text-sm text-muted">
            Abre Adicionar carta para pesquisares o catálogo pelo nome, ou usa o scan.
          </p>
        )}
      </section>

      {!isEmpty ? (
        <section className="space-y-3">
          <CollectionFilterControls
            setFilter={setFilter}
            typeFilter={typeFilter}
            setOptions={setOptions}
            onSetFilterChange={setSetFilter}
            onTypeFilterChange={setTypeFilter}
          >
            <label className="relative block min-w-0">
              <span className="sr-only">Pesquisar na coleção</span>
              <Search
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-brand-teal"
                size={21}
                aria-hidden
              />
              <input
                type="search"
                value={collectionQuery}
                onChange={(e) => setCollectionQuery(e.target.value)}
                placeholder="Nome, set ou código…"
                className={`input-field collection-search-field min-h-13 w-full pl-12 shadow-sm ${
                  collectionSearchClearVisible(collectionQuery) ? "pr-12" : ""
                }`}
              />
              {collectionSearchClearVisible(collectionQuery) ? (
                <button
                  type="button"
                  className="absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:bg-surface-elevated hover:text-foreground"
                  aria-label="Limpar pesquisa"
                  onClick={() => setCollectionQuery("")}
                >
                  <X className="size-4" aria-hidden />
                </button>
              ) : null}
            </label>
          </CollectionFilterControls>
        </section>
      ) : null}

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
              Usa Adicionar carta para pesquisares o catálogo, ou o scan para adicionares
              várias de uma vez.
            </p>
          </div>
        ) : gameEmpty ? (
          <div className="empty-state-brand px-6 py-9 text-center">
            <h2 className="text-lg font-bold">Nenhuma carta neste TCG</h2>
            <p className="mx-auto mt-2 max-w-sm text-sm text-muted">
              Escolhe Todos para ver a coleção completa.
            </p>
          </div>
        ) : filterEmpty ? (
          <div className="empty-state-brand px-6 py-9 text-center">
            <h2 className="text-lg font-bold">Nenhuma carta corresponde aos filtros</h2>
            <p className="mx-auto mt-2 max-w-sm text-sm text-muted">
              Limpa a pesquisa, a edição ou o tipo para veres mais cartas.
            </p>
            {filtersActive ? (
              <button
                type="button"
                className="btn-ghost mt-4"
                onClick={() => {
                  setCollectionQuery("");
                  setSetFilter("all");
                  setTypeFilter("all");
                }}
              >
                Limpar filtros
              </button>
            ) : null}
          </div>
        ) : viewMode === "grid" ? (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {groups.map((group) => (
              <li key={group.printingId} className="card flex min-w-0 flex-col gap-2 p-3">
                <button
                  type="button"
                  className="min-w-0 text-left"
                  onClick={() => setDetailId(group.printingId)}
                >
                  <div className="relative aspect-[5/7] w-full overflow-hidden rounded-lg bg-surface-elevated shadow-sm">
                    {group.imgUrl ? (
                      <CardArtImage
                        src={group.imgUrl}
                        alt=""
                        cardType={group.cardType}
                        fill
                        sizes="(max-width:640px) 45vw, 180px"
                      />
                    ) : null}
                    <span className="absolute right-1 top-1 rounded-full bg-brand-dark-teal/85 px-2 py-0.5 text-xs font-semibold text-brand-off-white">
                      ×{group.totalQuantity}
                    </span>
                  </div>
                  <div className="mt-2 min-w-0">
                    <p className="line-clamp-2 text-sm font-semibold leading-snug">{group.name}</p>
                    <p className="text-xs text-muted">
                      {group.setCode} · {finishSummary(group)}
                    </p>
                    {displayUnitEurTrend(group) != null ? (
                      <p className="mt-1 text-xs font-medium text-brand-teal">
                        {formatEurPt(displayUnitEurTrend(group)!)}
                      </p>
                    ) : null}
                    <CollectionTilePerformance
                      performance={performanceByPrinting.get(group.printingId) ?? null}
                    />
                  </div>
                </button>
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface text-lg"
                    aria-label={`Menos uma ${group.name}`}
                    disabled={saving}
                    onClick={() => requestStepper(group, "decrement")}
                  >
                    −
                  </button>
                  <span className="min-w-8 text-center tabular-nums font-medium">
                    {group.totalQuantity}
                  </span>
                  <button
                    type="button"
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface text-lg"
                    aria-label={`Mais uma ${group.name}`}
                    disabled={saving}
                    onClick={() => requestStepper(group, "increment")}
                  >
                    +
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="space-y-2">
            {groups.map((group) => (
              <li key={group.printingId} className="card flex items-center gap-3 p-3">
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  onClick={() => setDetailId(group.printingId)}
                >
                  {group.imgUrl ? (
                    <CardArtImage
                      src={group.imgUrl}
                      alt=""
                      cardType={group.cardType}
                      width={48}
                      height={68}
                      className="h-[68px] w-12 rounded-md shadow-sm"
                    />
                  ) : (
                    <div className="h-[68px] w-12 rounded-md bg-surface-elevated" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{group.name}</p>
                    <p className="text-xs text-muted">
                      {group.setCode} · {finishSummary(group)}
                    </p>
                    {displayUnitEurTrend(group) != null ? (
                      <p className="text-xs font-medium text-brand-teal">
                        {formatEurPt(displayUnitEurTrend(group)!)}
                      </p>
                    ) : null}
                    <CollectionTilePerformance
                      performance={performanceByPrinting.get(group.printingId) ?? null}
                    />
                  </div>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface text-lg"
                    aria-label={`Menos uma ${group.name}`}
                    disabled={saving}
                    onClick={() => requestStepper(group, "decrement")}
                  >
                    −
                  </button>
                  <span className="w-8 text-center tabular-nums font-medium">
                    {group.totalQuantity}
                  </span>
                  <button
                    type="button"
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface text-lg"
                    aria-label={`Mais uma ${group.name}`}
                    disabled={saving}
                    onClick={() => requestStepper(group, "increment")}
                  >
                    +
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <CollectionCardDetail
        group={detailGroup}
        performance={detailPerformance}
        onClose={() => setDetailId(null)}
      />

      <FinishPickerDialog
        open={finishPrompt != null}
        title={
          finishPrompt?.direction === "decrement"
            ? "Que versão queres retirar?"
            : "Que versão queres adicionar?"
        }
        finishes={
          finishPrompt
            ? finishesForStepper(finishPrompt.group, finishPrompt.direction)
            : []
        }
        quantities={
          finishPrompt
            ? Object.fromEntries(
                finishPrompt.group.copies.map((copy) => [copy.finish, copy.quantity]),
              )
            : undefined
        }
        onClose={() => setFinishPrompt(null)}
        onPick={(finish) => {
          if (!finishPrompt) {
            return;
          }
          const { group, direction } = finishPrompt;
          setFinishPrompt(null);
          void applyStepper(group, direction, finish);
        }}
      />

      <FinishPickerDialog
        open={searchFinishPrompt != null}
        title="Que versão queres adicionar?"
        finishes={searchFinishPrompt?.finishes ?? []}
        onClose={() => setSearchFinishPrompt(null)}
        onPick={(finish) => {
          if (!searchFinishPrompt) {
            return;
          }
          const { card, finishes, quantity } = searchFinishPrompt;
          setSearchFinishPrompt(null);
          const existing = rows.find((r) => r.printingId === card.id && r.finish === finish);
          void setQuantity(
            card.id,
            finish,
            nextQuantityAfterCollectionAdd(existing?.quantity ?? 0, quantity),
            card,
            finishes,
          );
        }}
      />
    </div>
  );
}
