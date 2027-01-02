"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CardArtImage } from "@/components/card-art-image";
import { Check, Minus, Plus, Search, X } from "lucide-react";
import type { ScanRecognition, ScanSuggestion } from "@/lib/recognition";
import {
  hasNormalAndFoil,
  type CardFinishOption,
} from "@/lib/printings/available-finishes";
import { catalogSearchInputProps } from "@/lib/printings/catalog-search-input";
import { formatCollectorLabel } from "@/lib/scan/collector-number";
import { searchSuggestionDetail } from "@/lib/printings/search-collector-label";
import { fetchPrintingVersions } from "@/lib/search-client";
import {
  canConfirmBatch,
  computeConfirmStats,
  isTrustedRecognition,
  type ConfirmBatchStats,
} from "@/lib/scan/confirm-batch-stats";

export type ConfirmRowSelection = {
  printingId?: string;
  quantity: number;
  skip?: boolean;
  finish: "normal" | "foil";
  /** Pesquisa manual aberta (botão Corrigir). */
  correcting: boolean;
  /** Utilizador confirmou a identificação (obrigatório em cartas reconhecidas). */
  validated: boolean;
};

export type SearchResult = {
  id: string;
  name: string;
  setCode: string;
  setName: string;
  imgUrl: string | null;
  cardType?: string | null;
  riftboundId?: string | null;
  collectorNumber?: number | null;
};

export type PickedPrinting = {
  id: string;
  name: string;
  detail: string;
  imgUrl: string | null;
  cardType?: string | null;
};

type Candidate = {
  id: string;
  recognition: ScanRecognition;
};

function scanSearchDetail(hit: SearchResult): string {
  if (hit.riftboundId) {
    return formatCollectorLabel(hit.riftboundId);
  }
  return searchSuggestionDetail({
    setCode: hit.setCode,
    setName: hit.setName,
    collectorNumber: hit.collectorNumber,
    riftboundId: hit.riftboundId,
  });
}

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
            cardType: recognition.cardType,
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
  finishesByPrintingId: Record<string, CardFinishOption[]>;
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
    finishesByPrintingId,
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
  const confirmGate = canConfirmBatch(candidates, selections);

  return (
    <section className="space-y-3">
      <div className="summary-teal-band rounded-2xl px-4 py-3">
        <p className="summary-label text-xs font-semibold uppercase tracking-wide text-[color:var(--cta-mint)]">
          Lote
        </p>
        <p className="font-display text-sm text-[color:var(--background)]">
          {stats.active} {stats.active === 1 ? "carta" : "cartas"}
          {stats.pending > 0
            ? ` · ${stats.ready} pronta${stats.ready === 1 ? "" : "s"} · ${stats.pending} a rever`
            : ` · ${stats.ready} pronta${stats.ready === 1 ? "" : "s"}`}
        </p>
      </div>
      <div className="space-y-1">
        <h2 className="font-display text-brand-teal">2. Confirmar lote</h2>
        <p className="text-sm text-muted">
          Revê as cartas abaixo. Se estiver tudo certo, confirma o lote no fim. Corrige com{" "}
          <strong>Corrigir</strong>, resolve dúvidas ou <strong>Ignorar</strong>.
        </p>
      </div>

      <ul className="scan-confirm-list space-y-2">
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
            availableFinishes={
              selections[c.id]?.printingId
                ? finishesByPrintingId[selections[c.id].printingId!]
                : undefined
            }
            onSelectionChange={(patch) => onSelectionChange(c.id, patch)}
            onSearchChange={(v) => onSearchChange(c.id, v)}
            onPick={(p) => onPickPrinting(c.id, p)}
            fromSearchResult={fromSearchResult}
            fromSuggestion={fromSuggestion}
          />
        ))}
      </ul>

      <div className="scan-confirm-footer safe-area-bottom fixed inset-x-0 z-40 border-t border-border bg-brand-off-white/95 px-4 py-3 shadow-[0_-4px_20px_rgba(0,0,0,0.06)] backdrop-blur-sm">
        <button
          type="button"
          onClick={onConfirm}
          disabled={loading || !confirmGate.ok}
          className="btn-primary w-full disabled:opacity-60"
        >
          {loading
            ? "A guardar…"
            : confirmGate.ok
              ? `Tudo certo — adicionar ${stats.ready} carta${stats.ready === 1 ? "" : "s"}`
              : "Revê o lote"}
        </button>
        {confirmGate.ok ? (
          <p className="mt-2 text-center text-xs text-muted">
            Quantidade total {stats.totalQty}
            {confirmGate.partial && confirmGate.message ? ` · ${confirmGate.message}` : ""}
          </p>
        ) : confirmGate.message ? (
          <p className="mt-2 text-center text-xs text-muted">{confirmGate.message}</p>
        ) : null}
      </div>
    </section>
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
  availableFinishes: CardFinishOption[] | undefined;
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
    availableFinishes,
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
          onClick={() => onSelectionChange({ skip: false, validated: false })}
        >
          Voltar a incluir
        </button>
      </li>
    );
  }

  if (rowIsCompact(recognition, selection)) {
    const trusted = isTrustedRecognition(recognition.kind);
    return (
      <li
        className={`card p-3 ${
          trusted || selection?.validated
            ? "border-l-4 border-l-brand-teal"
            : "border-l-4 border-l-brand-amber/60"
        }`}
      >
        <CompactRowBody
          label={label}
          recognition={recognition}
          selection={selection!}
          preview={preview}
          picked={picked}
          availableFinishes={availableFinishes}
          onSelectionChange={onSelectionChange}
          onPick={onPick}
          fromSearchResult={fromSearchResult}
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
        availableFinishes={availableFinishes}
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
  availableFinishes: CardFinishOption[] | undefined;
  onSelectionChange: (patch: Partial<ConfirmRowSelection>) => void;
  onPick: (printing: PickedPrinting) => void;
  fromSearchResult: (hit: SearchResult) => PickedPrinting;
}) {
  const {
    label,
    recognition,
    selection,
    preview,
    picked,
    availableFinishes,
    onSelectionChange,
    onPick,
    fromSearchResult,
  } = props;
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
        {picked?.imgUrl ? (
          <Thumb src={picked.imgUrl} alt={picked.name} catalog cardType={picked.cardType} />
        ) : null}
        <div className="min-w-0 flex-1 space-y-1 text-sm">
          {picked ? (
            <>
              <p className="font-medium leading-tight">{picked.name}</p>
              <p className="text-xs text-muted">{picked.detail}</p>
            </>
          ) : null}
          {selection.printingId ? (
            <VersionsBlock
              printingId={selection.printingId}
              selectedId={selection.printingId}
              onPick={(hit) => onPick(fromSearchResult(hit))}
            />
          ) : null}
        </div>
      </div>
      <RowControls
        selection={selection}
        availableFinishes={availableFinishes}
        onSelectionChange={onSelectionChange}
      />
      <RowActions
        selection={selection}
        correcting={selection.correcting}
        onCorrect={() => onSelectionChange({ correcting: true })}
        onCloseSearch={() => onSelectionChange({ correcting: false })}
        onSkip={() => onSelectionChange({ skip: true })}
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
  availableFinishes: CardFinishOption[] | undefined;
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
    availableFinishes,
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
      availableFinishes={availableFinishes}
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
  availableFinishes: CardFinishOption[] | undefined;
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
    availableFinishes,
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
        {picked?.imgUrl ? (
          <Thumb src={picked.imgUrl} alt={picked.name} catalog cardType={picked.cardType} />
        ) : null}
      </div>
      {picked ? (
        <p>
          <span className="font-medium text-foreground">{picked.name}</span>
          {picked.detail ? (
            <span className="block text-xs text-muted">{picked.detail}</span>
          ) : null}
        </p>
      ) : null}
      {selection?.printingId ? (
        <VersionsBlock
          printingId={selection.printingId}
          selectedId={selection.printingId}
          onPick={(hit) => onPick(fromSearchResult(hit))}
        />
      ) : null}
      {picked && selection ? (
        <RowControls
          selection={selection}
          availableFinishes={availableFinishes}
          onSelectionChange={onSelectionChange}
        />
      ) : null}
      {showSuggestions ? (
        <SuggestionsList
          pending={pending}
          onPick={(s) => {
            onPick(fromSuggestion(s));
            onSelectionChange({
              validated: true,
              correcting: false,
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
              validated: true,
              correcting: false,
            });
          }}
        />
      ) : null}
      <RowActions
        selection={selection}
        correcting={Boolean(selection?.correcting)}
        onCorrect={() => onSelectionChange({ correcting: true })}
        onCloseSearch={() => onSelectionChange({ correcting: false })}
        onSkip={() => onSelectionChange({ skip: true })}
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
                <CardArtImage
                  src={suggestion.imgUrl}
                  alt=""
                  cardType={suggestion.cardType}
                  width={36}
                  height={50}
                  className="h-[50px] w-9 shrink-0 rounded"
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

function VersionsBlock(props: {
  printingId: string;
  selectedId: string;
  onPick: (hit: SearchResult) => void;
}) {
  const { printingId, selectedId, onPick } = props;
  const [open, setOpen] = useState(false);
  const [versions, setVersions] = useState<SearchResult[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    setOpen(false);
    setVersions(null);
    void fetchPrintingVersions(printingId).then((hits) => {
      if (!cancelled) {
        setVersions(hits);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [printingId]);

  const others = (versions ?? []).filter((hit) => hit.id !== printingId);
  if (!versions || others.length === 0) {
    return null;
  }

  return (
    <div className="space-y-1">
      <button
        type="button"
        className="link-brand text-xs"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? "Esconder outras versões" : "Ver outras versões"}
      </button>
      {open ? (
        <ul className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-border p-1">
          {versions.map((hit) => (
            <li key={hit.id}>
              <button
                type="button"
                onClick={() => onPick(hit)}
                aria-pressed={selectedId === hit.id}
                className={`flex w-full min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-surface-elevated ${
                  selectedId === hit.id ? "search-result-selected" : ""
                }`}
              >
                {hit.imgUrl ? (
                  <CardArtImage
                    src={hit.imgUrl}
                    alt=""
                    cardType={hit.cardType}
                    width={28}
                    height={40}
                    className="h-10 w-7 shrink-0 rounded"
                  />
                ) : null}
                <span className="min-w-0">
                  <span className="block truncate font-medium">
                    {hit.name}
                    {selectedId === hit.id ? " ✓" : ""}
                  </span>
                  <span className="text-xs text-muted">{scanSearchDetail(hit)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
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
        <div className="relative">
          <input
            placeholder="Nome da carta…"
            className="input-field w-full min-w-0 pr-10"
            value={searchDraft}
            onChange={(e) => onSearchChange(e.target.value)}
            {...catalogSearchInputProps}
          />
          {searchDraft.length > 0 ? (
            <button
              type="button"
              className="absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:bg-surface-elevated hover:text-foreground"
              aria-label="Limpar pesquisa"
              onClick={() => onSearchChange("")}
            >
              <X className="size-4" aria-hidden />
            </button>
          ) : null}
        </div>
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
                  <CardArtImage
                    src={r.imgUrl}
                    alt=""
                    cardType={r.cardType}
                    width={28}
                    height={40}
                    className="h-10 w-7 shrink-0 rounded"
                  />
                ) : null}
                <span className="min-w-0">
                  <span className="block truncate font-medium">
                    {r.name}
                    {selectedId === r.id ? " ✓" : ""}
                  </span>
                  <span className="text-xs text-muted">
                    {scanSearchDetail(r)}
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

function Thumb(props: {
  src: string | null;
  alt: string;
  catalog?: boolean;
  cardType?: string | null;
}) {
  const { src, alt, catalog, cardType } = props;
  if (!src) {
    return (
      <div className="flex h-20 w-14 shrink-0 items-center justify-center rounded bg-surface-elevated text-[10px] text-muted">
        —
      </div>
    );
  }
  return (
    <figure className="shrink-0 space-y-0.5">
      {catalog ? (
        <CardArtImage
          src={src}
          alt={alt}
          cardType={cardType}
          width={56}
          height={78}
          className="h-20 w-14 rounded ring-1 ring-border"
        />
      ) : (
        <Image
          src={src}
          alt={alt}
          width={56}
          height={78}
          className="h-20 w-14 rounded object-cover ring-1 ring-border"
          unoptimized
        />
      )}
      <figcaption className="text-center text-[10px] text-muted">
        {catalog ? "Catálogo" : "Foto"}
      </figcaption>
    </figure>
  );
}

function RowControls(props: {
  selection: ConfirmRowSelection;
  availableFinishes: CardFinishOption[] | undefined;
  onSelectionChange: (patch: Partial<ConfirmRowSelection>) => void;
}) {
  const { selection, availableFinishes, onSelectionChange } = props;
  const showFinish = hasNormalAndFoil(availableFinishes);
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      {selection.validated ? (
        <span className="flex items-center gap-1 text-xs text-brand-teal">
          <Check className="size-4" aria-hidden />
          Escolhida
        </span>
      ) : null}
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
      {showFinish ? (
        <div className="flex rounded-lg border border-border p-0.5 text-xs">
          {(["normal", "foil"] as const).map((finish) => (
            <button
              key={finish}
              type="button"
              className={`min-h-8 rounded-md px-2.5 capitalize ${
                selection.finish === finish
                  ? "bg-brand-teal/15 font-semibold text-brand-teal"
                  : ""
              }`}
              onClick={() => onSelectionChange({ finish })}
            >
              {finish === "normal" ? "Normal" : "Foil"}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function RowActions(props: {
  selection: ConfirmRowSelection | undefined;
  correcting: boolean;
  onCorrect: () => void;
  onCloseSearch: () => void;
  onSkip: () => void;
}) {
  const { selection, correcting, onCorrect, onCloseSearch, onSkip } = props;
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
      <button type="button" className="btn-ghost min-h-9 text-sm text-muted" onClick={onSkip}>
        Ignorar
      </button>
    </div>
  );
}