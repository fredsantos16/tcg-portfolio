"use client";

import Image from "next/image";
import { Camera, FolderOpen, ImagePlus, LayoutGrid, Video } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { ScanLiveCamera } from "@/components/scan-live-camera";
import { ScanTableGridCamera } from "@/components/scan-table-grid-camera";
import type { ScanRecognition, ScanSuggestion } from "@/lib/recognition";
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
    case "image":
      return { label: `Reconhecida pela imagem · ${pct}`, tone: "ok" };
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

/** Impressão escolhida à mão (na pesquisa ou entre as sugestões). */
type PickedPrinting = {
  id: string;
  name: string;
  detail: string;
  imgUrl: string | null;
};

function fromSearchResult(hit: SearchResult): PickedPrinting {
  return { id: hit.id, name: hit.name, detail: `${hit.setCode} · ${hit.setName}`, imgUrl: hit.imgUrl };
}

function fromSuggestion(suggestion: ScanSuggestion): PickedPrinting {
  return {
    id: suggestion.printingId,
    name: suggestion.cardName,
    detail: formatCollectorLabel(suggestion.riftboundId),
    imgUrl: suggestion.imgUrl,
  };
}

/** A sugestão principal e as alternativas, para o utilizador escolher. */
function suggestionsOf(recognition: ScanRecognition): ScanSuggestion[] {
  const main: ScanSuggestion[] =
    recognition.printingId && recognition.cardName && recognition.setCode && recognition.riftboundId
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

const MIN_FILES_GALLERY = 2;
const MIN_FILES_CAMERA = 1;
const MAX_FILES = 6;

type ScanInputMode = "camera" | "gallery" | "table";
/** Mesa: foto completa (câmara nativa/galeria, deteção automática) ou câmara ao vivo com grelha. */
type MesaView = "photo" | "live";
/** Cada linha do lote é uma carta encontrada ou uma célula da grelha (pode estar vazia). */
type BatchUnit = "card" | "cell";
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
  const recognized = count(["number", "name", "image"]);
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
  const [pickedById, setPickedById] = useState<Record<string, PickedPrinting>>({});
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [messageIsError, setMessageIsError] = useState(false);
  const [mesaView, setMesaView] = useState<MesaView>("photo");
  const [mesaOverviewUrl, setMesaOverviewUrl] = useState<string | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [batchUnit, setBatchUnit] = useState<BatchUnit>("card");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const debounceRefs = useRef<Record<string, ReturnType<typeof setTimeout>>>(
    {},
  );
  const searchSeq = useRef<Record<string, number>>({});

  const minFiles = inputMode === "gallery" ? MIN_FILES_GALLERY : MIN_FILES_CAMERA;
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

  useEffect(() => {
    if (!mesaOverviewUrl) {
      return;
    }
    return () => URL.revokeObjectURL(mesaOverviewUrl);
  }, [mesaOverviewUrl]);

  // O OpenCV.js (deteção das cartas) pesa ~3,4 MB: começa a descarregá-lo
  // enquanto o utilizador prepara a mesa, para a primeira foto não esperar.
  useEffect(() => {
    const preload = () => {
      void import("@/lib/scan/opencv-loader")
        .then(({ loadOpenCv }) => loadOpenCv())
        .catch(() => {
          // Sem OpenCV a câmara ao vivo usa o recorte simples; a foto completa mostra o erro ao tentar.
        });
    };
    // Espera que a página (e a câmara) estejam estáveis: compilar o detector
    // ocupa o processador durante alguns centésimos de segundo.
    if (typeof window.requestIdleCallback === "function") {
      const handle = window.requestIdleCallback(preload, { timeout: 4000 });
      return () => window.cancelIdleCallback(handle);
    }
    const timer = window.setTimeout(preload, 2500);
    return () => window.clearTimeout(timer);
  }, []);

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
    setBatchUnit("card");
    setFiles((prev) => {
      const cap = inputMode === "table" ? TABLE_GRID_SLOTS : MAX_FILES;
      const merged = [...prev, ...allowed].slice(0, cap);
      if (prev.length + allowed.length > cap) {
        setStatus(`Máximo de ${cap} imagens — as extras foram ignoradas.`, true);
      }
      return merged;
    });
  }

  function replaceMesaBatch(batch: File[], unit: BatchUnit) {
    resetConfirmStep();
    setBatchUnit(unit);
    setFiles(batch.slice(0, TABLE_GRID_SLOTS));
    setMessage(null);
    setMessageIsError(false);
  }

  async function processMesaPhoto(photo: File) {
    setExtracting(true);
    resetConfirmStep();
    setFiles([]);
    setMesaOverviewUrl(null);
    setStatus("A procurar as cartas na foto…");
    try {
      const { extractCardsFromPhoto } = await import("@/lib/scan/card-extraction");
      const { cards, overview } = await extractCardsFromPhoto(photo);
      setMesaOverviewUrl(URL.createObjectURL(overview));
      if (cards.length === 0) {
        setStatus(
          "Não encontrei cartas na foto. Fotografa de cima, com boa luz, sem reflexos e com um pequeno espaço entre as cartas.",
          true,
        );
        return;
      }
      replaceMesaBatch(cards, "card");
      setStatus(
        `${plural(cards.length, "carta encontrada", "cartas encontradas")}. Confirma os contornos na foto e carrega em Analisar.`,
      );
    } catch {
      setStatus(
        "Não foi possível processar a foto. Verifica a ligação (a primeira vez descarrega o detector) e tenta de novo.",
        true,
      );
    } finally {
      setExtracting(false);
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
      let batch = files;
      if (inputMode === "gallery") {
        // Fotos soltas: encontra e endireita a carta em cada uma antes de ler.
        setStatus("A procurar a carta em cada foto…");
        const { straightenSingleCardPhoto } = await import("@/lib/scan/card-extraction");
        batch = [];
        for (const file of files) {
          batch.push(await straightenSingleCardPhoto(file));
        }
      }
      const { readCardFromFile } = await import("@/lib/scan/ocr-browser");
      const readings: (ScanOcrReading | undefined)[] = [];
      for (let i = 0; i < batch.length; i++) {
        setStatus(`A ler nome e número das cartas (${i + 1}/${batch.length})…`);
        try {
          readings.push(await readCardFromFile(batch[i]));
        } catch {
          // Sem leitura OCR o servidor ainda pode tentar a visão (se activa).
          readings.push(undefined);
        }
      }

      const images = await Promise.all(
        batch.map(async (file, index) => ({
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
        if (images[index]) {
          previews[c.id] = images[index].dataUrl;
        }
      });
      setCandidatePreviewById(previews);
      const initial: typeof selections = {};
      const draft: Record<string, string> = {};
      for (const c of data.candidates) {
        const { kind, printingId, cardName } = c.recognition;
        const accepted = kind === "number" || kind === "name" || kind === "image";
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

  function pickPrinting(candidateId: string, printing: PickedPrinting) {
    setSelections((prev) => ({
      ...prev,
      [candidateId]: { ...prev[candidateId], printingId: printing.id, skip: false },
    }));
    setPickedById((prev) => ({ ...prev, [candidateId]: printing }));
    setSearchResults((prev) => ({ ...prev, [candidateId]: [] }));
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
                setMesaView("photo");
                setMesaOverviewUrl(null);
                resetConfirmStep();
                setFiles([]);
              }}
            >
              <LayoutGrid size={16} aria-hidden />
              Mesa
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
          mesaView === "photo" ? (
            <>
              <p className="text-sm text-muted">
                Espalha até 6 cartas na mesa, com um pequeno espaço entre elas,
                e tira uma foto de cima. Cada carta é encontrada e endireitada
                automaticamente — não precisa de estar alinhada.
              </p>
              <ul className="list-disc space-y-0.5 pl-5 text-xs text-muted" aria-label="Dicas para a foto">
                <li>Superfície lisa e de uma só cor (um pano ou folha clara funciona melhor que mosaico).</li>
                <li>1–2 cm de espaço entre cartas; cartas encostadas podem ser lidas como uma só.</li>
                <li>Luz uniforme, sem reflexos fortes nas capas ou nas foils.</li>
                <li>Aproxima o telemóvel até as cartas ocuparem quase toda a foto.</li>
              </ul>
              <div className="flex flex-wrap gap-2">
                <label
                  className={`btn-primary inline-flex cursor-pointer items-center gap-2 focus-within:ring-2 focus-within:ring-brand-teal ${loading || extracting || candidates.length > 0 ? "pointer-events-none opacity-60" : ""}`}
                >
                  <Camera size={16} aria-hidden />
                  {extracting ? "A procurar cartas…" : "Fotografar mesa"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    capture="environment"
                    className="sr-only"
                    disabled={loading || extracting || candidates.length > 0}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        void processMesaPhoto(file);
                      }
                      e.target.value = "";
                    }}
                  />
                </label>
                <label
                  className={`btn-mint inline-flex cursor-pointer items-center gap-2 focus-within:ring-2 focus-within:ring-brand-teal ${loading || extracting || candidates.length > 0 ? "pointer-events-none opacity-60" : ""}`}
                >
                  <ImagePlus size={16} aria-hidden />
                  Escolher da galeria
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    disabled={loading || extracting || candidates.length > 0}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        void processMesaPhoto(file);
                      }
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>
              {mesaOverviewUrl ? (
                <figure className="space-y-1">
                  <Image
                    src={mesaOverviewUrl}
                    alt="Foto da mesa com as cartas encontradas contornadas e numeradas"
                    width={960}
                    height={720}
                    className="h-auto w-full max-w-lg rounded-lg"
                    unoptimized
                  />
                  <figcaption className="text-xs text-muted">
                    Cartas encontradas, pela ordem em que aparecem abaixo. Falta
                    alguma? Afasta-a das vizinhas e fotografa de novo.
                  </figcaption>
                </figure>
              ) : null}
              <button
                type="button"
                className="link-brand text-sm"
                onClick={() => {
                  setMesaView("live");
                  setMesaOverviewUrl(null);
                  resetConfirmStep();
                  setFiles([]);
                }}
              >
                Preferes a câmara ao vivo com grelha 2×3?
              </button>
            </>
          ) : (
            <>
              <p className="text-sm text-muted">
                Coloca até 6 cartas nos contornos (2 filas × 3 colunas) e
                fotografa de cima. Não precisam de encaixar na perfeição: cada
                carta é endireitada automaticamente e as células vazias são
                ignoradas.
              </p>
              <ScanTableGridCamera
                disabled={loading || candidates.length > 0}
                onMesaCapture={(cells) => replaceMesaBatch(cells, "cell")}
                onError={(text) => setStatus(text, true)}
              />
              <button
                type="button"
                className="link-brand text-sm"
                onClick={() => {
                  setMesaView("photo");
                  resetConfirmStep();
                  setFiles([]);
                }}
              >
                Voltar à foto com a câmara do telemóvel
              </button>
            </>
          )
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
              {inputMode === "table"
                ? batchUnit === "cell"
                  ? `${plural(files.length, "célula capturada", "células capturadas")}`
                  : `${plural(files.length, "carta pronta", "cartas prontas")} (já endireitadas)`
                : `${files.length} ficheiro(s) seleccionado(s)`}
              {!fileCountValid
                ? ` — precisas de entre ${minFiles} e ${maxFilesForMode}.`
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
                : (pickedById[c.id] ?? null)
              : null;
            const pendingSuggestions =
              !skipped && !selection?.printingId && recognition.kind === "uncertain"
                ? suggestionsOf(recognition)
                : [];
            return (
              <article
                key={c.id}
                className={`card p-4 ${skipped ? "opacity-60" : ""}`}
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-muted">
                    {batchUnit === "cell" ? `Célula ${index + 1}` : `Carta ${index + 1}`}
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
                          alt={`Recorte da ${batchUnit === "cell" ? "célula" : "carta"} ${index + 1}`}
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
                    {!skipped && picked?.imgUrl ? (
                      <figure className="space-y-1">
                        <Image
                          src={picked.imgUrl}
                          alt={picked.name}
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
                    (recognition.kind === "name" || recognition.kind === "image") &&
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
                    {pendingSuggestions.length > 0 ? (
                      <div className="space-y-2 rounded-lg border border-brand-amber/60 bg-brand-amber/10 p-2">
                        <p>{pendingSuggestions.length === 1 ? "Será esta?" : "Qual destas é?"}</p>
                        <ul className="space-y-1">
                          {pendingSuggestions.map((suggestion) => (
                            <li key={suggestion.printingId}>
                              <button
                                type="button"
                                onClick={() => pickPrinting(c.id, fromSuggestion(suggestion))}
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
                                  <span className="block truncate font-medium text-foreground">
                                    {suggestion.cardName}
                                  </span>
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
                                  onClick={() => pickPrinting(c.id, fromSearchResult(r))}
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