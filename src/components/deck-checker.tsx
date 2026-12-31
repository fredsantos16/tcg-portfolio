"use client";

import Link from "next/link";
import { ClipboardCheck } from "lucide-react";
import { useState } from "react";
import { PageHeader } from "@/components/page-header";
import type { DecklistCompareResult } from "@/lib/decklist/compare";
import { DECKLIST_MAX_CHARS } from "@/lib/decklist/parse";
import { formatEurPt } from "@/lib/format";

const PLACEHOLDER = `Legend:
1 Sett, The Boss

Champion:
1 Sett, Kingpin

MainDeck:
2 Vi, Peacekeeper

Rune Pool:
6 Body Rune

Sideboard:
1 Vi, Peacekeeper`;

export function DeckChecker() {
  const [decklist, setDecklist] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DecklistCompareResult | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = decklist.trim();
    if (!trimmed) {
      setError("Cola uma decklist para verificar.");
      setResult(null);
      return;
    }
    if (trimmed.length > DECKLIST_MAX_CHARS) {
      setError("A lista é demasiado longa. Cola só a decklist.");
      setResult(null);
      return;
    }

    setChecking(true);
    setError(null);
    try {
      const response = await fetch("/api/deck/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decklist: trimmed }),
      });
      let data: DecklistCompareResult & { error?: string; message?: string } = {
        complete: false,
        missing: [],
        unrecognized: [],
        totalEur: 0,
        partial: false,
        missingCopies: 0,
        pricedMissingCopies: 0,
      };
      try {
        data = (await response.json()) as typeof data;
      } catch {
        setError("Resposta inesperada do servidor. Tenta outra vez.");
        setResult(null);
        return;
      }
      if (!response.ok) {
        setError(
          data.message ??
            data.error ??
            "Não foi possível verificar a decklist. Tenta outra vez.",
        );
        setResult(null);
        return;
      }
      setResult(data);
    } catch {
      setError("Sem ligação. Verifica a rede e tenta outra vez.");
      setResult(null);
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        title="Verificar decklist"
        subtitle="Cola a lista. A app compara com a tua coleção e mostra só o que falta, com o trend mais baixo de cada carta. A lista não fica gravada."
      />

      <p className="text-sm">
        <Link href="/collection" className="link-brand">
          Voltar à coleção
        </Link>
      </p>

      <form className="card space-y-4 p-4" onSubmit={(event) => void onSubmit(event)}>
        <label className="flex flex-col gap-1.5">
          <span className="field-label">Decklist Riftbound</span>
          <textarea
            value={decklist}
            onChange={(event) => setDecklist(event.target.value)}
            maxLength={DECKLIST_MAX_CHARS}
            rows={16}
            spellCheck={false}
            placeholder={PLACEHOLDER}
            className="input-field min-h-64 w-full resize-y font-mono text-sm"
          />
        </label>
        <p className="text-sm text-muted">
          Conta Legend, Champion, MainDeck, Battlefields e Sideboard. A Rune Pool
          fica de fora. Qualquer impressão e acabamento que já tenhas conta para
          as cópias.
        </p>
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={checking}
          className="btn-primary inline-flex items-center justify-center gap-2"
        >
          <ClipboardCheck size={18} aria-hidden />
          {checking ? "A verificar…" : "Verificar"}
        </button>
      </form>

      {result ? <DeckCheckerResults result={result} /> : null}
    </div>
  );
}

function DeckCheckerResults({ result }: { result: DecklistCompareResult }) {
  if (result.complete) {
    return (
      <section className="summary-teal-band space-y-2">
        <h2 className="font-hero">Deck completa</h2>
        <p className="summary-label">
          Tens todas as cartas desta lista. A Rune Pool não entra nesta conta.
        </p>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      {result.missing.length > 0 ? (
        <section className="summary-teal-band flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h2 className="summary-label font-display">Ainda a comprar</h2>
            <p className="font-hero mt-1">
              {result.pricedMissingCopies > 0
                ? formatEurPt(result.totalEur)
                : "Sem preço"}
            </p>
            <p className="summary-label mt-2">
              {result.missingCopies === 1
                ? "1 carta em falta"
                : `${result.missingCopies} cartas em falta`}
              {result.partial
                ? ` · ${result.pricedMissingCopies} de ${result.missingCopies} com preço · estimativa parcial`
                : null}
            </p>
          </div>
        </section>
      ) : null}

      {result.missing.length > 0 ? (
        <section className="space-y-3">
          <h2 className="font-display text-brand-teal">Cartas em falta</h2>
          <ul className="space-y-3">
            {result.missing.map((card) => (
              <li key={card.name} className="card space-y-2 p-4">
                <p className="font-semibold">{card.name}</p>
                <p className="text-sm text-muted">
                  Tens {card.owned} · faltam {card.missing}
                </p>
                <p className="text-sm">
                  {card.unitTrend == null ? (
                    <span className="text-muted">Sem preço de trend</span>
                  ) : (
                    <>
                      {formatEurPt(card.unitTrend)} cada
                      {card.lineTotal != null
                        ? ` · ${formatEurPt(card.lineTotal)}`
                        : null}
                    </>
                  )}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {result.unrecognized.length > 0 ? (
        <section className="space-y-3">
          <h2 className="font-display text-brand-teal">Não reconhecidas</h2>
          <ul className="space-y-2">
            {result.unrecognized.map((card) => (
              <li key={card.name} className="card p-4">
                <p className="font-semibold">{card.name}</p>
                <p className="text-sm text-muted">Não reconhecida</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
