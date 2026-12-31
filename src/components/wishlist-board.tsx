"use client";

import Link from "next/link";
import { useState } from "react";
import { PageHeader } from "@/components/page-header";
import { formatEurPt } from "@/lib/format";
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
  const [error, setError] = useState<string | null>(null);

  async function removeCard(card: WishlistViewCard) {
    setBusyId(card.id);
    setError(null);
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

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader title={title} subtitle={subtitle} />

      <p className="text-sm">
        <Link href={backHref} className="link-brand">
          {backLabel}
        </Link>
      </p>

      {view.cards.length === 0 ? (
        <section className="card space-y-2 p-4">
          <p className="font-semibold">A lista está vazia.</p>
          <p className="text-sm text-muted">
            {readOnly
              ? "Este amigo ainda não guardou cartas em falta."
              : "Verifica uma decklist e toca em Guardar em falta. As quantidades somam-se se guardares outra verificação."}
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
                        disabled={busyId === card.id || clearing}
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
              disabled={clearing || busyId != null}
              onClick={() => void clearList()}
            >
              {clearing ? "A limpar…" : "Limpar lista"}
            </button>
          ) : null}
        </div>
      )}

      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
