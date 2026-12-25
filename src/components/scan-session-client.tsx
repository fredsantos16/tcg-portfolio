"use client";

import Image from "next/image";
import { FolderOpen, LayoutGrid, Video } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { ScanLiveCamera } from "@/components/scan-live-camera";
import { ScanTableGridCamera } from "@/components/scan-table-grid-camera";
import type { ScanRecognition } from "@/lib/recognition";
import type { ScanOcrReading } from "@/lib/scan/card-match";
import { formatCollectorLabel } from "@/lib/scan/collector-number";
import { TABLE_GRID_SLOTS } from "@/lib/scan/grid-layout";
import { fetchPrintingSearch } from "@/lib/search-client";

type Candidate = {
  id: string;
  suggestedName: string | null;
  suggestedPrintingId: string | null;
  recognition: ScanRecognition;
};

type CandidateStatus = {
  label: string;
  tone: "ok" | "warn" | "muted";
};

function describeCandidate(
  recognition: ScanRecognition,
  selection: { printingId?: string; skip?: boolean } | undefined,
): CandidateStatus {
  if (selection?.skip) {
    return recognition.kind === "empty"
      ? { label: "Célula vazia — ignorada", tone: "muted" }
      : { label: "Ignorada", tone: "muted" };
  }
  if (selection?.printingId && selection.printingId !== recognition.printingId) {
    return { label: "Escolhida por ti", tone: "ok" };
  }
  const pct = `${Math.round(recognition.confidence * 100)}%`;
  switch (recognition.kind) {
    case "number":
      return { label: "Reconhecida pelo número", tone: "ok" };
    case "name":
      return { label: `Reconhecida pelo nome · ${pct}`, tone: "ok" };
    case "uncertain":
      return selection?.printingId
        ? { label: "Confirmada por ti", tone: "ok" }
        : { label: `Possível correspondência · ${pct} — confirma`, tone: "warn" };
    case "empty":
      return { label: "Célula vazia", tone: "muted" };
    default:
      return selection?.printingId
        ? { label: "Escolhida por ti", tone: "ok" }
        : { label: "Não reconhecida — pesquisa ou ignora", tone: "warn" };
  }
}

const STATUS_TONE_CLASS: Record<CandidateStatus["tone"], string> = {
  ok: "bg-brand-teal/15 text-brand-teal",
  warn: "bg-brand-amber/15 text-foreground",
  muted: "bg-surface-elevated text-muted",
};

type SearchResult = {
  id: string;
  name: string;
  setCode: string;
  setName: string;
  imgUrl: string | null;
};

const MIN_FILES_GALLERY = 2;
const MIN_FILES_CAMERA = 1;
const MAX_FILES = 6;

type ScanInputMode = "camera" | "gallery" | "table";
const ACCEPTED_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

function plural(n: number, singular: string, pluralForm: string): string {
  return `${n} ${n === 1 ? singular : pluralForm}`;
}

function summarizeRecognition(candidates: Candidate[], visionEnabled: boolean): string {
  const count = (kinds: ScanRecognition["kind"][]) =>
    candidates.filter((c) => kinds.includes(c.recognition.kind)).length;
  const recognized = count(["number", "name"]);
  const uncertain = count(["uncertain"]);
  const unknown = count(["none"]);
  const empty = count(["empty"]);

  const parts = [`${plural(recognized, "reconhecida", "reconhecidas")}`];
  if (uncertain > 0) {
    parts.push(plural(uncertain, "a confirmar", "a confirmar"));
  }
  if (unknown > 0) {
    parts.push(plural(unknown, "sem leitura", "sem leitura"));
  }
  if (empty > 0) {
    parts.push(plural(empty, "célula vazia ignorada", "células vazias ignoradas"));
  }
  const hint =
    unknown > 0 && !visionEnabled
      ? " Pesquisa as cartas sem leitura ou marca-as como Ignorar."
      : " Revê o lote antes de adicionar.";
  return `${parts.join(" · ")}.${hint}`;
}

function isAllowedImage(file: File): boolean {
  if (ACCEPTED_TYPES.has(file.type)) {
    return true;
  }
  return /\.(jpe?g|png|webp)$/i.test(file.name);
}

export function ScanSessionClient({
  visionEnabled,
}: {
  visionEnabled: boolean;
}) {
  const [inputMode, setInputMode] = useState<ScanInputMode>("camera");
  const [files, setFiles] = useState<File[]>([]);
  const [filePreviews, setFilePreviews] = useState<string[]>([]);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [candidatePreviewById, setCandidatePreviewById] = useState<
    Record<string, string>
  >({});
  const [selections, setSelections] = useState<
    Record<string, { printingId?: string; quantity: number; skip?: boolean }>
  >({});
  const [searchResults, setSearchResults] = useState<
    Record<string, SearchResult[]>
  >({});
  const [searchDraft, setSearchDraft] = useState<Record<string, string>>({});
  const [pickedById, setPickedById] = useState<Record<string, SearchResult>>({});
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [messageIsError, setMessageIsError] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const debounceRefs = useRef<Record<string, ReturnType<typeof setTimeout>>>(
    {},
  );
  const searchSeq = useRef<Record<string, number>>({});

  const minFiles =
    inputMode === "table"
      ? TABLE_GRID_SLOTS
      : inputMode === "camera"
        ? MIN_FILES_CAMERA
        : MIN_FILES_GALLERY;
  const maxFilesForMode = inputMode === "table" ? TABLE_GRID_SLOTS : MAX_FILES;
  const fileCountValid =
    files.length >= minFiles && files.length <= maxFilesForMode;

  useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(f));
    setFilePreviews(urls);
    return () => {
      for (const u of urls) {
        URL.revokeObjectURL(u);
      }
    };
  }, [files]);

  function resetConfirmStep() {
    setCandidates([]);
    setSessionId(null);
    setSelections({});
    setSearchResults({});
    setSearchDraft({});
    setPickedById({});
    setCandidatePreviewById({});
  }

  function appendFiles(incoming: File[]) {
    const allowed = incoming.filter(isAllowedImage);
    if (allowed.length < incoming.length) {
      setStatus("Só imagens JPEG ou PNG são aceites.", true);
    } else if (messageIsError) {
      setMessage(null);
    }

    resetConfirmStep();
    setFiles((prev) => {
      const cap = inputMode === "table" ? TABLE_GRID_SLOTS : MAX_FILES;
      const merged = [...prev, ...allowed].slice(0, cap);
      if (prev.length + allowed.length > cap) {
        setStatus(`Máximo de ${cap} imagens — as extras foram ignoradas.`, true);
      }
      return merged;
    });
  }

  function replaceMesaBatch(cellFiles: File[]) {
    resetConfirmStep();
    setFiles(cellFiles.slice(0, TABLE_GRID_SLOTS));
    setMessage(null);
    setMessageIsError(false);
  }

  async function processMesaPhoto(file: File) {
    try {
      const { cropTableGridFromFile } = await import("@/lib/scan/crop-grid-image");
      const cells = await cropTableGridFromFile(file);
      replaceMesaBatch(cells);
      setStatus(
        "6 recortes prontos. Carrega em Analisar para ler o texto de cada célula.",
        false,
      );
    } catch {
      setStatus("Não foi possível recortar a foto na grelha 2×3.", true);
    }
  }

  function removeFileAt(index: number) {
    resetConfirmStep();
    setFiles((prev) => prev.filter((_, i) => i !== index));
  }

  async function fileToDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  function setStatus(text: string, isError = false) {
    setMessage(text);
    setMessageIsError(isError);
  }

  async function startSession() {
    if (!fileCountValid) {
      setStatus(
        inputMode === "camera"
          ? `Captura entre ${MIN_FILES_CAMERA} e ${MAX_FILES} cartas antes de analisar.`
          : `Escolhe entre ${MIN_FILES_GALLERY} e ${MAX_FILES} fotos ou ficheiros de imagem.`,
        true,
      );
      return;
    }
    setLoading(true);
    setStatus("");
    try {
      const { readCardFromFile } = await import("@/lib/scan/ocr-browser");
      const readings: (ScanOcrReading | undefined)[] = [];
      for (let i = 0; i < files.length; i++) {
        setStatus(`A ler nome e número das cartas (${i + 1}/${files.length})…`);
        try {
          readings.push(await readCardFromFile(files[i]));
        } catch {
          // Sem leitura OCR o servidor ainda pode tentar a visão (se activa).
          readings.push(undefined);
        }
      }

      const images = await Promise.all(
        files.map(async (file, index) => ({
          dataUrl: await fileToDataUrl(file),
          mimeType: file.type || "image/jpeg",
          ocr: readings[index],
        })),
      );

      const res = await fetch("/api/scan/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ images }),
      });
      let data: {
        sessionId?: string;
        candidates?: Candidate[];
        error?: string;
      } = {};
      try {
        data = await res.json();
      } catch {
        setStatus("Resposta inesperada do servidor.", true);
        return;
      }
      if (!res.ok || !data.sessionId || !data.candidates) {
        setStatus(data.error ?? "Falha ao analisar as imagens.", true);
        return;
      }
      setSessionId(data.sessionId);
      setCandidates(data.candidates);
      const previews: Record<string, string> = {};
      data.candidates.forEach((c, index) => {
        if (filePreviews[index]) {
          previews[c.id] = filePreviews[index];
        }
      });
      setCandidatePreviewById(previews);
      const initial: typeof selections = {};
      const draft: Record<string, string> = {};
      for (const c of data.candidates) {
        const { kind, printingId, cardName } = c.recognition;
        const accepted = kind === "number" || kind === "name";
        initial[c.id] = {
          printingId: accepted ? (printingId ?? undefined) : undefined,
          quantity: 1,
          skip: kind === "empty",
        };
        if (kind === "uncertain" && cardName) {
          draft[c.id] = cardName;
        }
      }
      setSelections(initial);
      setSearchDraft(draft);
      setSearchResults({});
      setStatus(summarizeRecognition(data.candidates, visionEnabled), false);
    } catch {
      setStatus(
        "Sem ligação. Verifica a rede e tenta analisar outra vez.",
        true,
      );
    } finally {
      setLoading(false);
    }
  }

  const runSearch = useCallback(async (candidateId: string, q: string) => {
    const trimmed = q.trim();
    if (trimmed.length < 2) {
      setSearchResults((prev) => ({ ...prev, [candidateId]: [] }));
      return;
    }
    const seq = (searchSeq.current[candidateId] ?? 0) + 1;
    searchSeq.current[candidateId] = seq;
    const hits = await fetchPrintingSearch(trimmed);
    if (searchSeq.current[candidateId] !== seq) {
      return;
    }
    setSearchResults((prev) => ({ ...prev, [candidateId]: hits }));
  }, []);

  useEffect(() => {
    const timers = debounceRefs.current;
    return () => {
      for (const id of Object.keys(timers)) {
        clearTimeout(timers[id]);
      }
    };
  }, []);

  function onSearchChange(candidateId: string, value: string) {
    setSearchDraft((prev) => ({ ...prev, [candidateId]: value }));
    const existing = debounceRefs.current[candidateId];
    if (existing) {
      clearTimeout(existing);
    }
    debounceRefs.current[candidateId] = setTimeout(() => {
      void runSearch(candidateId, value);
    }, 300);
  }

  function pickPrinting(candidateId: string, hit: SearchResult) {
    setSelections((prev) => ({
      ...prev,
      [candidateId]: { ...prev[candidateId], printingId: hit.id, skip: false },
    }));
    setPickedById((prev) => ({ ...prev, [candidateId]: hit }));
    setSearchResults((prev) => ({ ...prev, [candidateId]: [] }));
  }

  function acceptSuggestion(candidateId: string, recognition: ScanRecognition) {
    if (!recognition.printingId) {
      return;
    }
    const printingId = recognition.printingId;
    setSelections((prev) => ({
      ...prev,
      [candidateId]: { ...prev[candidateId], printingId, skip: false },
    }));
  }

  function toggleSkip(candidateId: string) {
    setSelections((prev) => {
      const cur = prev[candidateId];
      const nextSkip = !cur?.skip;
      return {
        ...prev,
        [candidateId]: {
          ...cur,
          quantity: cur?.quantity ?? 1,
          skip: nextSkip,
          printingId: nextSkip ? undefined : cur?.printingId,
        },
      };
    });
  }

  function clampQuantity(value: number): number {
    if (!Number.isFinite(value)) {
      return 1;
    }
    return Math.min(99, Math.max(1, Math.round(value)));
  }

  async function confirmAll() {
    if (!sessionId) {
      return;
    }

    for (const c of candidates) {
      const q = selections[c.id]?.quantity ?? 1;
      if (q < 1 || q > 99) {
        setStatus(
          "A quantidade tem de ser entre 1 e 99 em cada carta.",
          true,
        );
        return;
      }
    }

    const items = candidates.map((c) => ({
      candidateId: c.id,
      printingId: selections[c.id]?.printingId,
      quantity: clampQuantity(selections[c.id]?.quantity ?? 1),
      skip: selections[c.id]?.skip,
    }));
    const toAdd = items.filter((i) => i.printingId && !i.skip);
    if (toAdd.length === 0) {
      setStatus(
        "Escolhe pelo menos uma carta na pesquisa ou marca as restantes como Ignorar.",
        true,
      );
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/scan/session", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, items }),
      });
      let data: { added?: number; skipped?: number; error?: string } = {};
      try {
        data = await res.json();
      } catch {
        setStatus("Resposta inesperada ao confirmar.", true);
        return;
      }
      if (!res.ok) {
        setStatus(data.error ?? "Não foi possível confirmar. Tenta outra vez.", true);
        return;
      }
      const added = data.added ?? toAdd.length;
      const skipped =
        data.skipped ?? items.filter((i) => i.skip || !i.printingId).length;
      if (added === 0) {
        setStatus(
          "Nenhuma carta foi adicionada. Verifica as selecções e tenta outra vez.",
          true,
        );
        return;
      }
      setStatus(
        `${added} carta${added === 1 ? "" : "s"} adicionada${added === 1 ? "" : "s"} · ${skipped} ignorada${skipped === 1 ? "" : "s"}.`,
        false,
      );
      setFiles([]);
      resetConfirmStep();
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    } catch {
      setStatus("Sem ligação. As tuas selecções foram mantidas — tenta confirmar outra vez.", true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-w-0 space-y-6">
      <div className="rounded-xl border border-brand-teal/30 bg-brand-teal/5 px-4 py-3 text-sm text-foreground">
        A leitura do <strong>texto</strong> na carta (OCR gratuito no teu
        dispositivo) sugere nomes antes de confirmares.{" "}
        {visionEnabled
          ? "Com OpenAI configurada, fotos sem texto legível podem ainda ter sugestão por visão."
          : "Sem OpenAI, cartas ilegíveis ou foils pedem pesquisa manual."}
      </div>

      <section className="card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-brand-teal">
            {inputMode === "table"
              ? "1. Mesa (até 6 cartas)"
              : `1. Imagens (${minFiles}–${MAX_FILES} cartas)`}
          </h2>
          <div
            className="flex gap-1 rounded-full bg-surface-elevated p-1 text-sm"
            role="tablist"
            aria-label="Origem das imagens"
          >
            <button
              type="button"
              role="tab"
              aria-selected={inputMode === "camera"}
              className={`nav-pill ${inputMode === "camera" ? "bg-surface font-semibold shadow-sm" : "text-muted"}`}
              onClick={() => {
                setInputMode("camera");
                resetConfirmStep();
              }}
            >
              <Video size={16} aria-hidden />
              Câmara ao vivo
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={inputMode === "table"}
              className={`nav-pill ${inputMode === "table" ? "bg-surface font-semibold shadow-sm" : "text-muted"}`}
              onClick={() => {
                setInputMode("table");
                resetConfirmStep();
                setFiles([]);
              }}
            >
              <LayoutGrid size={16} aria-hidden />
              Mesa 2×3
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={inputMode === "gallery"}
              className={`nav-pill ${inputMode === "gallery" ? "bg-surface font-semibold shadow-sm" : "text-muted"}`}
              onClick={() => {
                setInputMode("gallery");
                resetConfirmStep();
              }}
            >
              <FolderOpen size={16} aria-hidden />
              Ficheiros
            </button>
          </div>
        </div>
        {inputMode === "table" ? (
          <>
            <p className="text-sm text-muted">
              Coloca até 6 cartas nos contornos (2 filas × 3 colunas),
              fotografa de cima e analisa o lote inteiro de uma vez. Cada carta
              é reconhecida pelo número de coleção (p.ex. «OGN · 124/298») ou
              pelo nome; células vazias são ignoradas automaticamente.
            </p>
            <ScanTableGridCamera
              disabled={loading || candidates.length > 0}
              onMesaCapture={replaceMesaBatch}
              onError={(text) => setStatus(text, true)}
            />
            <label className="upload-zone">
              <span className="font-medium text-foreground">
                Ou enviar uma foto da mesa
              </span>
              <span className="text-xs">JPEG ou PNG · grelha 2×3 automática</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                disabled={loading || candidates.length > 0}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    void processMesaPhoto(file);
                  }
                  e.target.value = "";
                }}
              />
            </label>
          </>
        ) : inputMode === "camera" ? (
          <>
            <p className="text-sm text-muted">
              Ideal para abrir boosters: mantém a câmara aberta, captura cada
              carta e analisa o lote quando quiseres (até {MAX_FILES} de cada
              vez).
            </p>
            <ScanLiveCamera
              disabled={loading || candidates.length > 0}
              capturesInBatch={files.length}
              maxCaptures={MAX_FILES}
              onCapture={(file) => appendFiles([file])}
              onError={(text) => setStatus(text, true)}
            />
          </>
        ) : (
          <>
            <p className="text-sm text-muted">
              Cada imagem corresponde a uma carta. Podes acrescentar várias
              fotos até ao limite — uma nova seleção junta às anteriores.
            </p>
            <label className="upload-zone">
              <span className="font-medium text-foreground">
                Escolher imagens ou tirar foto
              </span>
              <span className="text-xs">
                JPEG ou PNG · {MIN_FILES_GALLERY}–{MAX_FILES} ficheiros
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                multiple
                className="sr-only"
                onChange={(e) => {
                  const next = Array.from(e.target.files ?? []);
                  if (next.length > 0) {
                    appendFiles(next);
                  }
                  e.target.value = "";
                }}
              />
            </label>
          </>
        )}
        {files.length > 0 ? (
          <>
            <p
              className={`text-sm ${fileCountValid ? "text-muted" : "text-danger"}`}
            >
              {files.length} ficheiro(s) seleccionado(s)
              {!fileCountValid
                ? ` — precisas de entre ${minFiles} e ${MAX_FILES}.`
                : null}
            </p>
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {files.map((file, index) => (
                <li key={`${file.name}-${index}`} className="relative">
                  {filePreviews[index] ? (
                    <Image
                      src={filePreviews[index]}
                      alt=""
                      width={80}
                      height={112}
                      className="h-24 w-full rounded-md object-cover"
                      unoptimized
                    />
                  ) : null}
                  <p className="mt-1 truncate text-xs text-muted">{file.name}</p>
                  <button
                    type="button"
                    className="absolute right-1 top-1 rounded-full bg-brand-dark-teal/80 px-2 py-0.5 text-xs text-brand-off-white"
                    onClick={() => removeFileAt(index)}
                    aria-label={`Remover ${file.name}`}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : null}
        <button
          type="button"
          onClick={startSession}
          disabled={loading || !fileCountValid}
          className="btn-primary text-sm disabled:opacity-60"
        >
          {loading ? "A processar…" : "Analisar"}
        </button>
      </section>

      {candidates.length > 0 ? (
        <section className="space-y-4">
          <div className="space-y-1">
            <h2 className="font-display text-brand-teal">2. Confirmar lote</h2>
            <p className="text-sm text-muted">
              Nada é guardado até carregares em Adicionar. Corrige linhas
              incorrectas ou ignora células sem carta.
            </p>
          </div>
          {candidates.map((c, index) => {
            const selection = selections[c.id];
            const skipped = selection?.skip;
            const preview = candidatePreviewById[c.id] ?? null;
            const { recognition } = c;
            const status = describeCandidate(recognition, selection);
            const picked = selection?.printingId
              ? selection.printingId === recognition.printingId
                ? {
                    name: recognition.cardName ?? "",
                    detail: recognition.riftboundId
                      ? formatCollectorLabel(recognition.riftboundId)
                      : (recognition.setCode ?? ""),
                    imgUrl: recognition.imgUrl,
                  }
                : pickedById[c.id]
                  ? {
                      name: pickedById[c.id].name,
                      detail: `${pickedById[c.id].setCode} · ${pickedById[c.id].setName}`,
                      imgUrl: pickedById[c.id].imgUrl,
                    }
                  : null
              : null;
            const pendingSuggestion =
              !skipped &&
              !selection?.printingId &&
              recognition.kind === "uncertain" &&
              recognition.printingId
                ? recognition
                : null;
            return (
              <article
                key={c.id}
                className={`card p-4 ${skipped ? "opacity-60" : ""}`}
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-muted">
                    {inputMode === "table"
                      ? `Célula ${index + 1}`
                      : `Carta ${index + 1}`}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 ${STATUS_TONE_CLASS[status.tone]}`}>
                    {status.label}
                  </span>
                </div>
                <div
                  className={`flex gap-4 ${skipped ? "flex-row items-center" : "flex-col sm:flex-row"}`}
                >
                  <div className="flex shrink-0 gap-2">
                    {preview ? (
                      <figure className="space-y-1">
                        <Image
                          src={preview}
                          alt={`Recorte da ${inputMode === "table" ? "célula" : "carta"} ${index + 1}`}
                          width={96}
                          height={134}
                          className={`rounded object-cover ${skipped ? "h-16 w-12" : "h-32 w-24"}`}
                          unoptimized
                        />
                        <figcaption className="text-center text-[11px] text-muted">
                          Foto
                        </figcaption>
                      </figure>
                    ) : null}
                    {!skipped && (picked?.imgUrl || pendingSuggestion?.imgUrl) ? (
                      <figure className="space-y-1">
                        <Image
                          src={(picked?.imgUrl ?? pendingSuggestion?.imgUrl) as string}
                          alt={picked?.name ?? pendingSuggestion?.cardName ?? ""}
                          width={96}
                          height={134}
                          className="h-32 w-24 rounded object-cover"
                          unoptimized
                        />
                        <figcaption className="text-center text-[11px] text-muted">
                          Catálogo
                        </figcaption>
                      </figure>
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1 space-y-2 text-sm">
                    {picked ? (
                      <p>
                        <span className="font-medium text-foreground">{picked.name}</span>
                        {picked.detail ? (
                          <span className="block text-xs text-muted">{picked.detail}</span>
                        ) : null}
                      </p>
                    ) : null}
                    {picked &&
                    recognition.kind === "name" &&
                    selection?.printingId === recognition.printingId &&
                    recognition.otherPrintings > 0 ? (
                      <p className="text-xs text-muted">
                        Há {recognition.otherPrintings}{" "}
                        {recognition.otherPrintings === 1
                          ? "outra impressão"
                          : "outras impressões"}{" "}
                        com este nome — confirma a edição na pesquisa se for
                        outra.
                      </p>
                    ) : null}
                    {pendingSuggestion ? (
                      <div className="space-y-2 rounded-lg border border-brand-amber/60 bg-brand-amber/10 p-2">
                        <p>
                          Será{" "}
                          <span className="font-medium text-foreground">
                            {pendingSuggestion.cardName}
                          </span>
                          {pendingSuggestion.riftboundId ? (
                            <span className="text-xs text-muted">
                              {" "}
                              ({formatCollectorLabel(pendingSuggestion.riftboundId)})
                            </span>
                          ) : null}
                          ?
                        </p>
                        <button
                          type="button"
                          className="btn-mint min-h-9 px-3 text-sm"
                          onClick={() => acceptSuggestion(c.id, recognition)}
                        >
                          Sim, é esta
                        </button>
                      </div>
                    ) : null}
                    {skipped ? null : (
                      <>
                        <label className="flex flex-col gap-1.5">
                          <span className="field-label">Pesquisar carta</span>
                          <input
                            placeholder="Nome da carta…"
                            className="input-field w-full min-w-0"
                            value={searchDraft[c.id] ?? ""}
                            disabled={skipped}
                            onChange={(e) => onSearchChange(c.id, e.target.value)}
                          />
                        </label>
                        {(searchResults[c.id]?.length ?? 0) > 0 ? (
                          <ul className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-border p-1">
                            {searchResults[c.id].map((r) => (
                              <li key={r.id}>
                                <button
                                  type="button"
                                  disabled={skipped}
                                  onClick={() => pickPrinting(c.id, r)}
                                  aria-pressed={
                                    selections[c.id]?.printingId === r.id
                                  }
                                  className={`flex w-full min-w-0 items-center gap-2 rounded-md border border-transparent px-2 py-1.5 text-left hover:bg-surface-elevated ${
                                    selections[c.id]?.printingId === r.id
                                      ? "search-result-selected"
                                      : ""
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
                                      {selections[c.id]?.printingId === r.id
                                        ? " ✓"
                                        : ""}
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
                        <label className="flex flex-col gap-1.5 sm:flex-row sm:items-center">
                          <span className="field-label">Quantidade</span>
                          <input
                            type="number"
                            min={1}
                            max={99}
                            disabled={skipped}
                            value={selections[c.id]?.quantity ?? 1}
                            onChange={(e) =>
                              setSelections((prev) => ({
                                ...prev,
                                [c.id]: {
                                  ...prev[c.id],
                                  quantity: clampQuantity(Number(e.target.value)),
                                },
                              }))
                            }
                            className="input-field w-20"
                          />
                        </label>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleSkip(c.id)}
                      className={`btn-ghost text-sm ${skipped ? "ring-2 ring-brand-teal" : ""}`}
                      aria-pressed={skipped}
                    >
                      {skipped ? "Incluir carta" : "Ignorar"}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
          <button
            type="button"
            onClick={confirmAll}
            disabled={loading}
            className="btn-primary w-full"
          >
            {loading
              ? "A guardar…"
              : (() => {
                  const n = candidates.filter(
                    (c) =>
                      selections[c.id]?.printingId && !selections[c.id]?.skip,
                  ).length;
                  return n > 0
                    ? `Adicionar ${n} carta${n === 1 ? "" : "s"} à coleção`
                    : "Adicionar à coleção";
                })()}
          </button>
        </section>
      ) : null}

      {message ? (
        <p
          role={messageIsError ? "alert" : "status"}
          aria-live={messageIsError ? "assertive" : "polite"}
          className={`text-sm ${messageIsError ? "text-danger" : "text-muted"}`}
        >
          {message}
        </p>
      ) : null}
    </div>
  );
}