"use client";

import Link from "next/link";
import { ClipboardCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PageHeader } from "@/components/page-header";
import type {
  DecklistCompareResult,
  MissingDecklistCard,
} from "@/lib/decklist/compare";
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
  const [formOpen, setFormOpen] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!result || formOpen) {
      return;
    }
    resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [result, formOpen]);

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
      setFormOpen(false);
      setSaveMessage(null);
      setSaveError(null);
    } catch {
      setError("Sem ligação. Verifica a rede e tenta outra vez.");
      setResult(null);
    } finally {
      setChecking(false);
    }
  }

  async function saveMissing() {
    if (!result || result.missing.length === 0) {
      return;
    }
    setSaving(true);
    setSaveError(null);
    setSaveMessage(null);
    try {
      const response = await fetch("/api/wishlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cards: result.missing.map((card) => ({
            name: card.name,
            quantity: card.missing,
          })),
        }),
      });
      let data: { error?: string; message?: string } = {};
      try {
        data = (await response.json()) as typeof data;
      } catch {
        setSaveError("Resposta inesperada do servidor. Tenta outra vez.");
        return;
      }
      if (!response.ok) {
        setSaveError(
          data.message ??
            data.error ??
            "Não foi possível guardar as cartas em falta. Tenta outra vez.",
        );
        return;
      }
      setSaveMessage("Guardado na lista de desejos. Se guardares outra vez, as quantidades somam-se.");
    } catch {
      setSaveError("Sem ligação. Verifica a rede e tenta outra vez.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        title="Verificar decklist"
        subtitle="Cola a lista. A app compara com a tua coleção e mostra só o que falta, com o trend mais baixo de cada carta. A verificação não fica gravada; podes guardar as cartas em falta na lista de desejos."
      />

      <p className="text-sm">
        <Link href="/collection" className="link-brand">
          Voltar à coleção
        </Link>
      </p>

      {formOpen ? (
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
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">Lista verificada. Podes alterá-la e voltar a comparar.</p>
          <button
            type="button"
            className="btn-mint inline-flex items-center justify-center"
            onClick={() => setFormOpen(true)}
          >
            Alterar lista
          </button>
        </div>
      )}

      {result ? (
        <div ref={resultsRef} className="scroll-mt-[calc(var(--app-header-height)+0.75rem)] space-y-4">
          {result.missing.length > 0 ? (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                className="btn-primary inline-flex items-center justify-center"
                disabled={saving}
                onClick={() => void saveMissing()}
              >
                {saving ? "A guardar…" : "Guardar em falta"}
              </button>
              <Link href="/wishlist" className="link-brand text-sm">
                Ver lista de desejos
              </Link>
            </div>
          ) : null}
          {saveMessage ? (
            <p className="text-sm text-brand-teal">{saveMessage}</p>
          ) : null}
          {saveError ? (
            <p role="alert" className="text-sm text-danger">
              {saveError}
            </p>
          ) : null}
          <DeckCheckerResults result={result} />
        </div>
      ) : null}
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
    <div className="space-y-4">
      {result.missing.length > 0 ? (
        <section className="summary-teal-band sticky top-[var(--app-header-height)] z-10 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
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
        <section className="card overflow-hidden p-0">
          <h2 className="font-display px-4 pt-4 text-brand-teal">Cartas em falta</h2>
          <ul>
            {result.missing.map((card) => (
              <MissingDecklistRow key={card.name} card={card} />
            ))}
          </ul>
        </section>
      ) : null}

      {result.unrecognized.length > 0 ? (
        <section className="card overflow-hidden p-0">
          <h2 className="font-display px-4 pt-4 text-brand-teal">Não reconhecidas</h2>
          <ul>
            {result.unrecognized.map((card) => (
              <li
                key={card.name}
                className="flex items-baseline justify-between gap-3 border-t border-border px-4 py-2.5"
              >
                <p className="min-w-0 truncate font-semibold">{card.name}</p>
                <p className="shrink-0 text-sm text-muted">Não reconhecida</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function MissingDecklistRow({ card }: { card: MissingDecklistCard }) {
  return (
    <li className="flex items-start justify-between gap-3 border-t border-border px-4 py-2.5">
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
        <p className="font-semibold tabular-nums">Faltam {card.missing}</p>
        <p className="text-xs tabular-nums text-muted">
          {card.lineTotal == null ? "—" : formatEurPt(card.lineTotal)}
        </p>
      </div>
    </li>
  );
}
