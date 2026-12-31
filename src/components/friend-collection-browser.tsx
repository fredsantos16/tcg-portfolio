"use client";

import Link from "next/link";
import { LayoutGrid, List, Search, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { CardArtImage } from "@/components/card-art-image";
import { CollectionCardDetail } from "@/components/collection-card-detail";
import { CollectionFilterControls } from "@/components/collection-filter-controls";
import { PageHeader } from "@/components/page-header";
import { TcgFilter } from "@/components/tcg-filter";
import {
  collectionSearchClearVisible,
  type CollectionSetFilterValue,
  type CollectionTypeFilterValue,
} from "@/lib/collection-filters";
import {
  displayUnitEurTrend,
  groupCollectionRows,
  type CollectionGroup,
} from "@/lib/collection-groups";
import { countUniqueCards } from "@/lib/collection-summary";
import {
  browseFriendCollection,
  friendEntriesToHoldings,
  type FriendCollectionEntry,
} from "@/lib/friend-collection";
import { formatEurPt } from "@/lib/format";
import type { GameFilter } from "@/lib/games";
import type { CardFinishOption } from "@/lib/printings/available-finishes";

const FINISH_LABELS: Record<CardFinishOption, string> = {
  normal: "Normal",
  foil: "Foil",
};

function finishSummary(group: CollectionGroup): string {
  if (group.copies.length === 1) {
    return FINISH_LABELS[group.copies[0]!.finish];
  }
  return group.copies
    .map((copy) => `${copy.quantity} ${FINISH_LABELS[copy.finish].toLowerCase()}`)
    .join(" · ");
}

export function FriendCollectionBrowser({
  friendId,
  displayName,
  initialEntries,
}: {
  friendId: string;
  displayName: string;
  initialEntries: FriendCollectionEntry[];
}) {
  const rows = useMemo(
    () => friendEntriesToHoldings(initialEntries),
    [initialEntries],
  );
  const [collectionQuery, setCollectionQuery] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [gameFilter, setGameFilter] = useState<GameFilter>("all");
  const [setFilter, setSetFilter] = useState<CollectionSetFilterValue>("all");
  const [typeFilter, setTypeFilter] = useState<CollectionTypeFilterValue>("all");
  const [detailId, setDetailId] = useState<string | null>(null);

  const browse = useMemo(
    () =>
      browseFriendCollection(rows, {
        gameFilter,
        query: collectionQuery,
        setFilter,
        typeFilter,
      }),
    [rows, gameFilter, collectionQuery, setFilter, typeFilter],
  );
  const { gameRows, setOptions, groups, totals } = browse;
  const uniqueCards = useMemo(() => countUniqueCards(gameRows), [gameRows]);
  const detailGroup =
    groupCollectionRows(gameRows).find((group) => group.printingId === detailId) ??
    groups.find((group) => group.printingId === detailId) ??
    null;

  const isEmpty = rows.length === 0;
  const gameEmpty = !isEmpty && gameRows.length === 0;
  const filterEmpty = !isEmpty && !gameEmpty && groups.length === 0;
  const filtersActive =
    collectionQuery.trim().length > 0 || setFilter !== "all" || typeFilter !== "all";

  useEffect(() => {
    if (setFilter === "all") {
      return;
    }
    if (!setOptions.some((option) => option.setCode === setFilter)) {
      setSetFilter("all");
    }
  }, [setFilter, setOptions]);

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        title={`Coleção de ${displayName}`}
        subtitle="Só leitura — vês o que este amigo partilhou contigo."
      />

      <TcgFilter
        value={gameFilter}
        onChange={setGameFilter}
        label="Filtrar coleção por TCG"
      />

      <section className="summary-teal-band">
        {!isEmpty ? (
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
                    : "Preços indisponíveis"}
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
        ) : (
          <>
            <p className="summary-label font-display">Valor estimado</p>
            <p className="font-hero mt-1">Coleção vazia</p>
          </>
        )}
      </section>

      <p className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
        <Link href="/friends" className="link-brand">
          ← Voltar aos amigos
        </Link>
        <Link href={`/friends/${friendId}/wishlist`} className="link-brand">
          Lista de desejos
        </Link>
      </p>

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
          <div className="empty-state-brand px-5 py-8 text-center">
            <p className="font-display text-brand-teal">Ainda sem cartas</p>
            <p className="mt-2 text-sm text-muted">
              Este amigo ainda não adicionou cartas à coleção partilhada.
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
                  </div>
                </button>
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
                  </div>
                  <span className="shrink-0 tabular-nums text-sm font-medium text-muted">
                    ×{group.totalQuantity}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <CollectionCardDetail
        group={detailGroup}
        performance={null}
        onClose={() => setDetailId(null)}
      />
    </div>
  );
}
