"use client";

import Image from "next/image";
import Link from "next/link";
import { Check, ChevronDown, ChevronUp, Minus, Plus, Search } from "lucide-react";
import type { ScanRecognition, ScanSuggestion } from "@/lib/recognition";
import { formatCollectorLabel } from "@/lib/scan/collector-number";
import {
  computeConfirmStats,
  type ConfirmBatchStats,
} from "@/lib/scan/confirm-batch-stats";

export type ConfirmRowSelection = {
  printingId?: string;
  quantity: number;
  skip?: boolean;
  finish: "normal" | "foil";
  /** Pesquisa manual aberta (botão Corrigir). */
  correcting: boolean;
  /** Linha revista e minimizada. */
  collapsed: boolean;
  /** Incluir no lote ao carregar Adicionar (opt-out). */
  included: boolean;
};

export type SearchResult = {
  id: string;
  name: string;
  setCode: string;
  setName: string;
  imgUrl: string | null;
};

export type PickedPrinting = {
  id: string;
  name: string;
  detail: string;
  imgUrl: string | null;
};

type Candidate = {
  id: string;
  recognition: ScanRecognition;
};

const AUTO_KINDS = new Set<ScanRecognition["kind"]>(["number", "name", "image"]);

function suggestionsOf(recognition: ScanRecognition): ScanSuggestion[] {
  const main: ScanSuggestion[] =
    recognition.printingId &&
    recognition.cardName &&
    recognition.setCode &&
    recognition.riftboundId
      ? [
          {
            printingId: recognition.printingId,
            cardName: recognition.cardName,
            setCode: recognition.setCode,
            riftboundId: recognition.riftboundId,
            imgUrl: recognition.imgUrl,
            confidence: recognition.confidence,
          },
        ]
      : [];
  return [...main, ...recognition.alternatives];
}

function needsAttention(
  recognition: ScanRecognition,
  selection: ConfirmRowSelection | undefined,
): boolean {
  if (selection?.skip || recognition.kind === "empty") {
    return false;
  }
  if (selection?.correcting) {
    return true;
  }
  if (recognition.kind === "uncertain" || recognition.kind === "none") {
    return !selection?.printingId;
  }
  return false;
}

function rowIsCompact(
  recognition: ScanRecognition,
  selection: ConfirmRowSelection | undefined,
): boolean {
  if (!selection || selection.skip || recognition.kind === "empty") {
    return false;
  }
  if (selection.correcting) {
    return false;
  }
  if (needsAttention(recognition, selection)) {
    return false;
  }
  return Boolean(selection.printingId);
}

function statusShort(recognition: ScanRecognition, selection: ConfirmRowSelection | undefined): string {
  if (selection?.skip) {
    return recognition.kind === "empty" ? "Vazia" : "Ignorada";
  }
  if (!selection?.included) {
    return "Não incluída";
  }
  switch (recognition.kind) {
    case "number":
      return "Pelo número";
    case "name":
      return "Pelo nome";
    case "image":
      return "Pela imagem";
    case "uncertain":
    case "none":
      return selection?.printingId ? "Confirmada" : "A rever";
    default:
      return selection?.printingId ? "Escolhida" : "A rever";
  }
}

export type { ConfirmBatchStats };

export function ScanConfirmBatch(props: {
  batchUnit: "card" | "cell";
  candidates: Candidate[];
  previewById: Record<string, string>;
  selections: Record<string, ConfirmRowSelection>;
  searchDraft: Record<string, string>;
  searchResults: Record<string, SearchResult[]>;
  pickedById: Record<string, PickedPrinting>;
  loading: boolean;
  success: { added: number; skipped: number } | null;
  onSelectionChange: (candidateId: string, patch: Partial<ConfirmRowSelection>) => void;
  onSearchChange: (candidateId: string, value: string) => void;
  onPickPrinting: (candidateId: string, printing: PickedPrinting) => void;
  onConfirm: () => void;
  onScanAnother: () => void;
  fromSearchResult: (hit: SearchResult) => PickedPrinting;
  fromSuggestion: (suggestion: ScanSuggestion) => PickedPrinting;
}) {
  const {
    batchUnit,
    candidates,
    previewById,
    selections,
    searchDraft,
    searchResults,
    pickedById,
    loading,
    success,
    onSelectionChange,
    onSearchChange,
    onPickPrinting,
    onConfirm,
    onScanAnother,
    fromSearchResult,
    fromSuggestion,
  } = props;

  if (success) {
    return (
      <section className="card space-y-4 p-6 text-center">
        <p className="font-display text-lg text-brand-teal">
          {success.added} carta{success.added === 1 ? "" : "s"} adicionada{success.added === 1 ? "" : "s"} à coleção
        </p>
        {success.skipped > 0 ? (
          <p className="text-sm text-muted">
            {success.skipped} {success.skipped === 1 ? "linha ignorada" : "linhas ignoradas"} neste lote.
          </p>
        ) : null}
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link href="/collection" className="btn-primary text-sm">
            Ver coleção
          </Link>
          <button type="button" className="btn-mint text-sm" onClick={onScanAnother}>
            Escanear outra mesa
          </button>
        </div>
      </section>
    );
  }

  const stats = computeConfirmStats(candidates, selections);

  return (
    <section className="space-y-3">
      <div className="space-y-1">
        <h2 className="font-display text-brand-teal">2. Confirmar lote</h2>
        <p className="text-sm text-muted">
          As cartas reconhecidas entram no lote automaticamente. Desmarca <strong>Incluir</strong> para
          excluir, ou usa <strong>Corrigir</strong> para pesquisar outra impressão.
        </p>
      </div>

      <div className="card sticky top-0 z-10 space-y-3 p-3 shadow-sm">
        <p className="text-sm font-medium text-foreground">
          {stats.recognized} reconhecida{stats.recognized === 1 ? "" : "s"}
          {stats.review > 0 ? (
            <>
              {" "}
              · <span className="text-brand-amber">{stats.review} a rever</span>
            </>
          ) : null}
        </p>
        <p className="text-xs text-muted">
          Vais adicionar {stats.included} carta{stats.included === 1 ? "" : "s"} (quantidade total {stats.totalQty})
          {stats.excluded > 0 ? ` · ${stats.excluded} excluída${stats.excluded === 1 ? "" : "s"}` : ""}
        </p>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted">Qty todas:</span>
          {([1, 2, 3] as const).map((n) => (
            <button
              key={n}
              type="button"
              className="min-h-8 rounded-lg border border-border bg-surface px-2.5 font-medium hover:bg-surface-elevated"
              onClick={() => {
                for (const c of candidates) {
                  const sel = selections[c.id];
                  if (sel?.printingId && sel.included && !sel.skip) {
                    onSelectionChange(c.id, { quantity: n });
                  }
                }
              }}
            >
              {n}
            </button>
          ))}
        </div>
        <FinishAllRow candidates={candidates} selections={selections} onSelectionChange={onSelectionChange} />
      </div>

      <ul className="space-y-2 pb-24">
        {candidates.map((c, index) => (
          <ConfirmRow
            key={c.id}
            index={index}
            batchUnit={batchUnit}
            candidate={c}
            preview={previewById[c.id] ?? null}
            selection={selections[c.id]}
            searchDraft={searchDraft[c.id] ?? ""}
            searchHits={searchResults[c.id] ?? []}
            picked={resolvePicked(c, selections[c.id], pickedById[c.id])}
            onSelectionChange={(patch) => onSelectionChange(c.id, patch)}
            onSearchChange={(v) => onSearchChange(c.id, v)}
            onPick={(p) => onPickPrinting(c.id, p)}
            fromSearchResult={fromSearchResult}
            fromSuggestion={fromSuggestion}
          />
        ))}
      </ul>

      <div className="safe-area-bottom fixed inset-x-0 bottom-0 z-20 border-t border-border bg-brand-off-white/95 px-4 py-3 backdrop-blur-sm">
        <button
          type="button"
          onClick={onConfirm}
          disabled={loading || stats.included === 0}
          className="btn-primary w-full disabled:opacity-60"
        >
          {loading
            ? "A guardar…"
            : stats.included > 0
              ? `Adicionar ${stats.included} carta${stats.included === 1 ? "" : "s"} à coleção`
              : "Escolhe cartas para adicionar"}
        </button>
        {stats.review > 0 && stats.included > 0 ? (
          <p className="mt-2 text-center text-xs text-muted">
            {stats.review} por resolver não {stats.review === 1 ? "será adicionada" : "serão adicionadas"}
          </p>
        ) : null}
      </div>
    </section>
  );
}

function FinishAllRow(props: {
  candidates: Candidate[];
  selections: Record<string, ConfirmRowSelection>;
  onSelectionChange: (id: string, patch: Partial<ConfirmRowSelection>) => void;
}) {
  const { candidates, selections, onSelectionChange } = props;
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <span className="text-muted">Acabamento todas:</span>
      {(["normal", "foil"] as const).map((finish) => (
        <button
          key={finish}
          type="button"
          className="min-h-8 rounded-lg border border-border bg-surface px-2.5 capitalize hover:bg-surface-elevated"
          onClick={() => {
            for (const c of candidates) {
              const sel = selections[c.id];
              if (sel?.printingId && sel.included && !sel.skip) {
                onSelectionChange(c.id, { finish });
              }
            }
          }}
        >
          {finish === "normal" ? "Normal" : "Foil"}
        </button>
      ))}
    </div>
  );
}

function resolvePicked(
  candidate: Candidate,
  selection: ConfirmRowSelection | undefined,
  picked: PickedPrinting | undefined,
): PickedPrinting | null {
  if (!selection?.printingId || selection.skip) {
    return null;
  }
  if (picked) {
    return picked;
  }
  const { recognition } = candidate;
  if (selection.printingId === recognition.printingId && recognition.cardName) {
    return {
      id: recognition.printingId,
      name: recognition.cardName,
      detail: recognition.riftboundId
        ? formatCollectorLabel(recognition.riftboundId)
        : (recognition.setCode ?? ""),
      imgUrl: recognition.imgUrl,
    };
  }
  return null;
}

function ConfirmRow(props: {
  index: number;
  batchUnit: "card" | "cell";
  candidate: Candidate;
  preview: string | null;
  selection: ConfirmRowSelection | undefined;
  searchDraft: string;
  searchHits: SearchResult[];
  picked: PickedPrinting | null;
  onSelectionChange: (patch: Partial<ConfirmRowSelection>) => void;
  onSearchChange: (value: string) => void;
  onPick: (printing: PickedPrinting) => void;
  fromSearchResult: (hit: SearchResult) => PickedPrinting;
  fromSuggestion: (suggestion: ScanSuggestion) => PickedPrinting;
}) {
  const {
    index,
    batchUnit,
    candidate,
    preview,
    selection,
    searchDraft,
    searchHits,
    picked,
    onSelectionChange,
    onSearchChange,
    onPick,
    fromSearchResult,
    fromSuggestion,
  } = props;
  const { recognition } = candidate;
  const label = batchUnit === "cell" ? `Célula ${index + 1}` : `Carta ${index + 1}`;

  if (selection?.skip) {
    return (
      <li className="card flex items-center justify-between gap-2 px-3 py-2 opacity-60">
        <span className="text-sm text-muted">{label} · {statusShort(recognition, selection)}</span>
        <button
          type="button"
          className="btn-ghost min-h-9 text-xs"
          onClick={() => onSelectionChange({ skip: false, included: true })}
        >
          Incluir de novo
        </button>
      </li>
    );
  }

  if (rowIsCompact(recognition, selection) && selection?.collapsed) {
    return (
      <li className="card flex items-center gap-2 px-3 py-2">
        <Check className="size-4 shrink-0 text-brand-teal" aria-hidden />
        <span className="min-w-0 flex-1 truncate text-sm">
          <span className="font-medium">{picked?.name}</span>
          {picked?.detail ? (
            <span className="text-muted"> · {picked.detail}</span>
          ) : null}
        </span>
        <span className="text-xs text-muted">×{selection.quantity}</span>
        <button
          type="button"
          className="btn-ghost min-h-9 px-2"
          aria-label="Expandir linha"
          onClick={() => onSelectionChange({ collapsed: false })}
        >
          <ChevronDown className="size-4" />
        </button>
      </li>
    );
  }

  if (rowIsCompact(recognition, selection)) {
    return (
      <li
        className={`card p-3 ${selection?.included ? "border-l-4 border-l-brand-teal" : "opacity-70"}`}
      >
        <CompactRowBody
          label={label}
          recognition={recognition}
          selection={selection!}
          preview={preview}
          picked={picked}
          onSelectionChange={onSelectionChange}
        />
      </li>
    );
  }

  return (
    <li className="card border-brand-amber/40 p-4">
      <ExpandedRowBody
        label={label}
        recognition={recognition}
        selection={selection}
        preview={preview}
        picked={picked}
        searchDraft={searchDraft}
        searchHits={searchHits}
        onSelectionChange={onSelectionChange}
        onSearchChange={onSearchChange}
        onPick={onPick}
        fromSearchResult={fromSearchResult}
        fromSuggestion={fromSuggestion}
      />
    </li>
  );
}

function CompactRowBody(props: {
  label: string;
  recognition: ScanRecognition;
  selection: ConfirmRowSelection;
  preview: string | null;
  picked: PickedPrinting | null;
  onSelectionChange: (patch: Partial<ConfirmRowSelection>) => void;
}) {
  const { label, recognition, selection, preview, picked, onSelectionChange } = props;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-medium text-muted">{label}</span>
        <span className="rounded-full bg-brand-teal/15 px-2 py-0.5 text-brand-teal">
          {statusShort(recognition, selection)}
        </span>
      </div>
      <div className="flex gap-3">
        <Thumb src={preview} alt="Foto" />
        {picked?.imgUrl ? <Thumb src={picked.imgUrl} alt={picked.name} catalog /> : null}
        <div className="min-w-0 flex-1 space-y-1 text-sm">
          {picked ? (
            <>
              <p className="font-medium leading-tight">{picked.name}</p>
              <p className="text-xs text-muted">{picked.detail}</p>
            </>
          ) : null}
          {recognition.otherPrintings > 0 &&
          selection.printingId === recognition.printingId &&
          AUTO_KINDS.has(recognition.kind) ? (
            <p className="text-xs text-muted">
              Há {recognition.otherPrintings} outra{recognition.otherPrintings === 1 ? "" : "s"}{" "}
              impressão{recognition.otherPrintings === 1 ? "" : "ões"} — usa Corrigir se for outra
              edição.
            </p>
          ) : null}
        </div>
      </div>
      <RowControls selection={selection} onSelectionChange={onSelectionChange} />
      <RowActions
        selection={selection}
        correcting={selection.correcting}
        onCorrect={() => onSelectionChange({ correcting: true, collapsed: false })}
        onCloseSearch={() => onSelectionChange({ correcting: false })}
        onCollapse={() => onSelectionChange({ collapsed: true, correcting: false })}
        onSkip={() => onSelectionChange({ skip: true, included: false })}
      />
    </div>
  );
}

function ExpandedRowBody(props: {
  label: string;
  recognition: ScanRecognition;
  selection: ConfirmRowSelection | undefined;
  preview: string | null;
  picked: PickedPrinting | null;
  searchDraft: string;
  searchHits: SearchResult[];
  onSelectionChange: (patch: Partial<ConfirmRowSelection>) => void;
  onSearchChange: (value: string) => void;
  onPick: (printing: PickedPrinting) => void;
  fromSearchResult: (hit: SearchResult) => PickedPrinting;
  fromSuggestion: (suggestion: ScanSuggestion) => PickedPrinting;
}) {
  const {
    label,
    recognition,
    selection,
    preview,
    picked,
    searchDraft,
    searchHits,
    onSelectionChange,
    onSearchChange,
    onPick,
    fromSearchResult,
    fromSuggestion,
  } = props;
  const pending = suggestionsOf(recognition).filter(
    (s, i, arr) => arr.findIndex((x) => x.printingId === s.printingId) === i,
  );
  const showSuggestions =
    !selection?.printingId && pending.length > 0 && recognition.kind === "uncertain";

  return (
    <ExpandedContent
      label={label}
      recognition={recognition}
      selection={selection}
      preview={preview}
      picked={picked}
      showSuggestions={showSuggestions}
      pending={pending}
      searchDraft={searchDraft}
      searchHits={searchHits}
      onSelectionChange={onSelectionChange}
      onSearchChange={onSearchChange}
      onPick={onPick}
      fromSearchResult={fromSearchResult}
      fromSuggestion={fromSuggestion}
    />
  );
}

function ExpandedContent(props: {
  label: string;
  recognition: ScanRecognition;
  selection: ConfirmRowSelection | undefined;
  preview: string | null;
  picked: PickedPrinting | null;
  showSuggestions: boolean;
  pending: ScanSuggestion[];
  searchDraft: string;
  searchHits: SearchResult[];
  onSelectionChange: (patch: Partial<ConfirmRowSelection>) => void;
  onSearchChange: (value: string) => void;
  onPick: (printing: PickedPrinting) => void;
  fromSearchResult: (hit: SearchResult) => PickedPrinting;
  fromSuggestion: (suggestion: ScanSuggestion) => PickedPrinting;
}) {
  const {
    label,
    recognition,
    selection,
    preview,
    picked,
    showSuggestions,
    pending,
    searchDraft,
    searchHits,
    onSelectionChange,
    onSearchChange,
    onPick,
    fromSearchResult,
    fromSuggestion,
  } = props;

  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-medium text-muted">{label}</span>
        <span className="rounded-full bg-brand-amber/15 px-2 py-0.5">
          {statusShort(recognition, selection)}
        </span>
      </div>
      <div className="flex gap-2">
        <Thumb src={preview} alt="Foto" />
        {picked?.imgUrl ? <Thumb src={picked.imgUrl} alt={picked.name} catalog /> : null}
      </div>
      {picked ? (
        <p>
          <span className="font-medium text-foreground">{picked.name}</span>
          {picked.detail ? (
            <span className="block text-xs text-muted">{picked.detail}</span>
          ) : null}
        </p>
      ) : null}
      {picked && selection ? (
        <RowControls
          selection={{ ...selection, quantity: selection.quantity, finish: selection.finish }}
          onSelectionChange={onSelectionChange}
        />
      ) : null}
      {showSuggestions ? (
        <SuggestionsList
          pending={pending}
          onPick={(s) => {
            onPick(fromSuggestion(s));
            onSelectionChange({
              included: true,
              correcting: false,
              collapsed: true,
            });
          }}
        />
      ) : null}
      {!selection?.printingId || selection.correcting ? (
        <SearchBlock
          searchDraft={searchDraft}
          searchHits={searchHits}
          selectedId={selection?.printingId}
          onSearchChange={onSearchChange}
          onPick={(hit) => {
            onPick(fromSearchResult(hit));
            onSelectionChange({
              included: true,
              correcting: false,
              collapsed: true,
            });
          }}
        />
      ) : null}
      <RowActions
        selection={selection}
        correcting={Boolean(selection?.correcting)}
        onCorrect={() => onSelectionChange({ correcting: true, collapsed: false })}
        onCloseSearch={() => onSelectionChange({ correcting: false })}
        onCollapse={() =>
          onSelectionChange({ collapsed: true, correcting: false })
        }
        onSkip={() => onSelectionChange({ skip: true, included: false })}
      />
    </div>
  );
}

function SuggestionsList(props: {
  pending: ScanSuggestion[];
  onPick: (s: ScanSuggestion) => void;
}) {
  const { pending, onPick } = props;
  return (
    <div className="space-y-2 rounded-lg border border-brand-amber/60 bg-brand-amber/10 p-2">
      <p className="font-medium">{pending.length === 1 ? "Será esta?" : "Qual destas é?"}</p>
      <ul className="space-y-1">
        {pending.slice(0, 3).map((suggestion) => (
          <li key={suggestion.printingId}>
            <button
              type="button"
              onClick={() => onPick(suggestion)}
              className="flex min-h-11 w-full min-w-0 items-center gap-2 rounded-md border border-border bg-surface px-2 py-1.5 text-left hover:bg-surface-elevated"
            >
              {suggestion.imgUrl ? (
                <Image
                  src={suggestion.imgUrl}
                  alt=""
                  width={36}
                  height={50}
                  className="h-[50px] w-9 shrink-0 rounded object-cover"
                  unoptimized
                />
              ) : null}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{suggestion.cardName}</span>
                <span className="text-xs text-muted">
                  {formatCollectorLabel(suggestion.riftboundId)} ·{" "}
                  {Math.round(suggestion.confidence * 100)}%
                </span>
              </span>
              <span className="btn-mint min-h-8 shrink-0 px-3 text-xs">É esta</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SearchBlock(props: {
  searchDraft: string;
  searchHits: SearchResult[];
  selectedId?: string;
  onSearchChange: (value: string) => void;
  onPick: (hit: SearchResult) => void;
}) {
  const { searchDraft, searchHits, selectedId, onSearchChange, onPick } = props;
  return (
    <>
      <label className="flex flex-col gap-1.5">
        <span className="field-label flex items-center gap-1">
          <Search className="size-3.5" aria-hidden />
          Pesquisar carta
        </span>
        <input
          placeholder="Nome da carta…"
          className="input-field w-full min-w-0"
          value={searchDraft}
          onChange={(e) => onSearchChange(e.target.value)}
        />
      </label>
      {searchHits.length > 0 ? (
        <ul className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-border p-1">
          {searchHits.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => onPick(r)}
                aria-pressed={selectedId === r.id}
                className={`flex w-full min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-surface-elevated ${
                  selectedId === r.id ? "search-result-selected" : ""
                }`}
              >
                {r.imgUrl ? (
                  <Image
                    src={r.imgUrl}
                    alt=""
                    width={28}
                    height={40}
                    className="h-10 w-7 shrink-0 rounded object-cover"
                    unoptimized
                  />
                ) : null}
                <span className="min-w-0">
                  <span className="block truncate font-medium">
                    {r.name}
                    {selectedId === r.id ? " ✓" : ""}
                  </span>
                  <span className="text-xs text-muted">
                    {r.setCode} · {r.setName}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}

function Thumb(props: { src: string | null; alt: string; catalog?: boolean }) {
  const { src, alt, catalog } = props;
  if (!src) {
    return (
      <div className="flex h-20 w-14 shrink-0 items-center justify-center rounded bg-surface-elevated text-[10px] text-muted">
        —
      </div>
    );
  }
  return (
    <figure className="shrink-0 space-y-0.5">
      <Image
        src={src}
        alt={alt}
        width={56}
        height={78}
        className="h-20 w-14 rounded object-cover ring-1 ring-border"
        unoptimized
      />
      <figcaption className="text-center text-[10px] text-muted">
        {catalog ? "Catálogo" : "Foto"}
      </figcaption>
    </figure>
  );
}

function RowControls(props: {
  selection: ConfirmRowSelection;
  onSelectionChange: (patch: Partial<ConfirmRowSelection>) => void;
}) {
  const { selection, onSelectionChange } = props;
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          className="size-4 rounded border-border accent-brand-teal"
          checked={selection.included}
          onChange={(e) => onSelectionChange({ included: e.target.checked })}
        />
        <span>Incluir</span>
      </label>
      <div className="flex items-center gap-1">
        <span className="text-xs text-muted">Qty</span>
        <button
          type="button"
          className="btn-ghost flex size-9 items-center justify-center p-0"
          aria-label="Menos um"
          onClick={() =>
            onSelectionChange({ quantity: Math.max(1, selection.quantity - 1) })
          }
        >
          <Minus className="size-4" />
        </button>
        <span className="min-w-[1.5rem] text-center font-medium">{selection.quantity}</span>
        <button
          type="button"
          className="btn-ghost flex size-9 items-center justify-center p-0"
          aria-label="Mais um"
          onClick={() =>
            onSelectionChange({ quantity: Math.min(99, selection.quantity + 1) })
          }
        >
          <Plus className="size-4" />
        </button>
      </div>
      <div className="flex rounded-lg border border-border p-0.5 text-xs">
        {(["normal", "foil"] as const).map((finish) => (
          <button
            key={finish}
            type="button"
            className={`min-h-8 rounded-md px-2.5 capitalize ${
              selection.finish === finish ? "bg-brand-teal/15 font-semibold text-brand-teal" : ""
            }`}
            onClick={() => onSelectionChange({ finish })}
          >
            {finish === "normal" ? "Normal" : "Foil"}
          </button>
        ))}
      </div>
    </div>
  );
}

function RowActions(props: {
  selection: ConfirmRowSelection | undefined;
  correcting: boolean;
  onCorrect: () => void;
  onCloseSearch: () => void;
  onCollapse: () => void;
  onSkip: () => void;
}) {
  const { selection, correcting, onCorrect, onCloseSearch, onCollapse, onSkip } = props;
  if (!selection?.printingId) {
    return (
      <button type="button" className="btn-ghost text-sm" onClick={onSkip}>
        Ignorar
      </button>
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      {!correcting ? (
        <button type="button" className="btn-ghost min-h-9 text-sm" onClick={onCorrect}>
          Corrigir
        </button>
      ) : (
        <button
          type="button"
          className="btn-ghost min-h-9 text-sm"
          onClick={onCloseSearch}
        >
          Fechar pesquisa
        </button>
      )}
      <button
        type="button"
        className="btn-ghost min-h-9 text-sm"
        onClick={onCollapse}
        aria-label="Marcar como revista"
      >
        <ChevronUp className="mr-1 inline size-4" aria-hidden />
        Revi
      </button>
      <button type="button" className="btn-ghost min-h-9 text-sm text-muted" onClick={onSkip}>
        Ignorar
      </button>
    </div>
  );
}