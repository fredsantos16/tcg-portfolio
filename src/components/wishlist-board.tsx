"use client";

import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CardArtImage } from "@/components/card-art-image";
import { PageHeader } from "@/components/page-header";
import {
  clampCollectionAddQuantity,
  COLLECTION_ADD_QUANTITY_MAX,
  COLLECTION_ADD_QUANTITY_MIN,
} from "@/lib/collection-filters";
import { formatEurPt } from "@/lib/format";
import { catalogSearchInputProps } from "@/lib/printings/catalog-search-input";
import { searchSuggestionDetail } from "@/lib/printings/search-collector-label";
import { fetchPrintingSearch } from "@/lib/search-client";
import { groupWishlistSearchHits, type WishlistSearchCard } from "@/lib/wishlist/search";
import type { WishlistView, WishlistViewCard } from "@/lib/wishlist/view";

export function WishlistBoard({
  title,
  subtitle,
  initialView,
  readOnly,
  backHref,
  backLabel,
}: {
  title: string;
  subtitle: string;
  initialView: WishlistView;
  readOnly: boolean;
  backHref: string;
  backLabel: string;
}) {
  const [view, setView] = useState(initialView);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<WishlistSearchCard[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchHint, setSearchHint] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(COLLECTION_ADD_QUANTITY_MIN);
  const [addOpen, setAddOpen] = useState(false);
  const quantityRef = useRef(quantity);
  const searchSeq = useRef(0);
  quantityRef.current = quantity;

  useEffect(() => {
    if (readOnly) {
      return;
    }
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
    const handle = window.setTimeout(() => {
      void (async () => {
        const hits = await fetchPrintingSearch(trimmed);
        if (seq !== searchSeq.current) {
          return;
        }
        const grouped = groupWishlistSearchHits(hits);
        setResults(grouped);
        setSearching(false);
        if (grouped.length === 0) {
          setSearchHint("Nenhuma carta encontrada — tenta outro nome ou edição.");
        }
      })();
    }, 300);
    return () => window.clearTimeout(handle);
  }, [query, readOnly]);

  function changeQuantity(next: number) {
    setQuantity(clampCollectionAddQuantity(next));
  }

  async function removeCard(card: WishlistViewCard) {
    setBusyId(card.id);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/wishlist/${card.id}`, { method: "DELETE" });
      const data = (await response.json()) as WishlistView & {
        error?: string;
        message?: string;
      };
      if (!response.ok) {
        setError(data.message ?? data.error ?? "Não foi possível tirar a carta.");
        return;
      }
      setView(data);
    } catch {
      setError("Sem ligação. Verifica a rede e tenta outra vez.");
    } finally {
      setBusyId(null);
    }
  }

  async function clearList() {
    setClearing(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/wishlist", { method: "DELETE" });
      if (!response.ok) {
        let message = "Não foi possível limpar a lista.";
        try {
          const data = (await response.json()) as { error?: string; message?: string };
          message = data.message ?? data.error ?? message;
        } catch {
          // keep the fallback
        }
        setError(message);
        return;
      }
      setView({
        cards: [],
        copies: 0,
        pricedCopies: 0,
        totalEur: 0,
        partial: false,
      });
    } catch {
      setError("Sem ligação. Verifica a rede e tenta outra vez.");
    } finally {
      setClearing(false);
    }
  }

  async function addCard(card: WishlistSearchCard) {
    const copies = clampCollectionAddQuantity(quantityRef.current);
    setAdding(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/wishlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cards: [{ name: card.name, quantity: copies }],
        }),
      });
      const data = (await response.json()) as WishlistView & {
        error?: string;
        message?: string;
      };
      if (!response.ok) {
        setError(data.message ?? data.error ?? "Não foi possível adicionar a carta.");
        return;
      }
      setView(data);
      setQuery("");
      setResults([]);
      setQuantity(COLLECTION_ADD_QUANTITY_MIN);
      setNotice(
        copies === 1
          ? `${card.name} entrou na Wishlist.`
          : `${copies} cópias de ${card.name} entraram na Wishlist.`,
      );
    } catch {
      setError("Sem ligação. Verifica a rede e tenta outra vez.");
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader title={title} subtitle={subtitle} />

      <p className="text-sm">
        <Link href={backHref} className="link-brand">
          {backLabel}
        </Link>
      </p>

      {!readOnly ? (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-brand-teal">Adicionar carta</h2>
            <button
              type="button"
              className="btn-primary inline-flex items-center justify-center gap-2"
              aria-expanded={addOpen}
              aria-controls="wishlist-adicionar-carta-painel"
              onClick={() => {
                setAddOpen((open) => !open);
                if (addOpen) {
                  setQuery("");
                  setResults([]);
                  setSearchHint(null);
                  setQuantity(COLLECTION_ADD_QUANTITY_MIN);
                }
              }}
            >
              <Plus size={18} aria-hidden />
              {addOpen ? "Fechar" : "Adicionar carta"}
            </button>
          </div>
          {addOpen ? (
            <div id="wishlist-adicionar-carta-painel" className="card space-y-3 p-4">
          <label className="relative block min-w-0">
            <span className="sr-only">Pesquisar carta no catálogo</span>
            <Search
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-brand-teal"
              size={21}
              aria-hidden
            />
            <input
              type="search"
              value={query}
              readOnly={adding}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Nome ou código da edição…"
              className="input-field min-h-13 w-full pl-12 shadow-sm"
              {...catalogSearchInputProps}
            />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <span className="field-label" id="wishlist-quantidade-label">
              Quantidade
            </span>
            <div
              className="flex items-center gap-2"
              role="group"
              aria-labelledby="wishlist-quantidade-label"
            >
              <button
                type="button"
                className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface text-lg"
                aria-label="Menos uma cópia a adicionar"
                disabled={adding || quantity <= COLLECTION_ADD_QUANTITY_MIN}
                onClick={() => changeQuantity(quantity - 1)}
              >
                −
              </button>
              <input
                type="number"
                inputMode="numeric"
                min={COLLECTION_ADD_QUANTITY_MIN}
                max={COLLECTION_ADD_QUANTITY_MAX}
                value={quantity}
                disabled={adding}
                aria-label="Quantidade a adicionar"
                className="input-field w-16 text-center tabular-nums"
                onChange={(event) => {
                  const parsed = Number(event.target.value);
                  if (event.target.value.trim() === "") {
                    return;
                  }
                  changeQuantity(parsed);
                }}
                onBlur={() => changeQuantity(quantity)}
              />
              <button
                type="button"
                className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface text-lg"
                aria-label="Mais uma cópia a adicionar"
                disabled={adding || quantity >= COLLECTION_ADD_QUANTITY_MAX}
                onClick={() => changeQuantity(quantity + 1)}
              >
                +
              </button>
            </div>
            <p className="text-sm text-muted">
              Deixa 1 para adicionar com um toque. Se a carta já estiver na Wishlist,
              estas cópias somam-se.
            </p>
          </div>
          {searching ? <p className="text-xs text-muted">A pesquisar…</p> : null}
          {searchHint ? <p className="text-sm text-muted">{searchHint}</p> : null}
          {results.length > 0 ? (
            <ul className="grid max-h-72 gap-2 overflow-y-auto sm:grid-cols-2">
              {results.map((card) => (
                <li key={card.oracleId ?? card.id}>
                  <button
                    type="button"
                    disabled={adding}
                    onClick={() => void addCard(card)}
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
                      <span className="text-xs text-muted">{searchSuggestionDetail(card)}</span>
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
              Abre Adicionar carta para pesquisares o catálogo, ou verifica uma decklist e toca em
              Guardar em falta.
            </p>
          )}
        </section>
      ) : null}

      {view.cards.length === 0 ? (
        <section className="card space-y-2 p-4">
          <p className="font-semibold">A Wishlist está vazia.</p>
          <p className="text-sm text-muted">
            {readOnly
              ? "Este amigo ainda não guardou cartas em falta."
              : "Abre Adicionar carta para pesquisares uma carta, ou verifica uma decklist e toca em Guardar em falta. As quantidades somam-se."}
          </p>
          {!readOnly ? (
            <p className="text-sm">
              <Link href="/deck" className="link-brand">
                Verificar decklist
              </Link>
            </p>
          ) : null}
        </section>
      ) : (
        <div className="space-y-4">
          <section className="summary-teal-band sticky top-[var(--app-header-height)] z-10">
            <h2 className="summary-label font-display">Ainda a comprar</h2>
            <p className="font-hero mt-1">
              {view.pricedCopies > 0 ? formatEurPt(view.totalEur) : "Sem preço"}
            </p>
            <p className="summary-label mt-2">
              {view.copies === 1 ? "1 carta" : `${view.copies} cartas`}
              {view.partial
                ? ` · ${view.pricedCopies} de ${view.copies} com preço · estimativa parcial`
                : null}
            </p>
          </section>

          <section className="card overflow-hidden p-0">
            <h2 className="font-display px-4 pt-4 text-brand-teal">Cartas a comprar</h2>
            <ul>
              {view.cards.map((card) => (
                <li
                  key={card.id}
                  className="flex items-start justify-between gap-3 border-t border-border px-4 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{card.name}</p>
                    <p className="text-xs text-muted">
                      Tens {card.owned}
                      {card.unitTrend == null
                        ? " · Sem preço de trend"
                        : ` · ${formatEurPt(card.unitTrend)} cada`}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-semibold tabular-nums">Comprar {card.quantity}</p>
                    <p className="text-xs tabular-nums text-muted">
                      {card.lineTotal == null ? "—" : formatEurPt(card.lineTotal)}
                    </p>
                    {!readOnly ? (
                      <button
                        type="button"
                        className="link-brand mt-1 text-xs"
                        disabled={busyId === card.id || clearing || adding}
                        onClick={() => void removeCard(card)}
                      >
                        {busyId === card.id ? "A tirar…" : "Tirar"}
                      </button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {!readOnly ? (
            <button
              type="button"
              className="btn-mint inline-flex items-center justify-center"
              disabled={clearing || adding || busyId != null}
              onClick={() => void clearList()}
            >
              {clearing ? "A limpar…" : "Limpar lista"}
            </button>
          ) : null}
        </div>
      )}

      {notice ? <p className="text-sm text-brand-teal">{notice}</p> : null}
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
