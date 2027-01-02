"use client";

import Image from "next/image";
import { Camera, FolderOpen, ImagePlus, LayoutGrid, Video } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ScanConfirmBatch,
  type ConfirmRowSelection,
} from "@/components/scan-confirm-batch";
import { ScanLiveCamera } from "@/components/scan-live-camera";
import { ScanTableGridCamera } from "@/components/scan-table-grid-camera";
import type { ScanRecognition, ScanSuggestion } from "@/lib/recognition";
import type { ScanOcrReading } from "@/lib/scan/card-match";
import { formatCollectorLabel } from "@/lib/scan/collector-number";
import { searchSuggestionDetail } from "@/lib/printings/search-collector-label";
import { MAX_LIVE_BATCH, MAX_MESA_BATCH } from "@/lib/scan/batch-limits";
import {
  parseScanApiJson,
  scanAnalyzeFailureMessage,
  scanSessionBodyExceedsSafeLimit,
  scanSessionRequestBody,
  scanUploadDataUrlBudget,
} from "@/lib/scan/scan-upload";
import { TABLE_GRID_SLOTS } from "@/lib/scan/grid-layout";
import {
  canConfirmBatch,
  isRowReadyForBatch,
  isTrustedRecognition,
} from "@/lib/scan/confirm-batch-stats";
import {
  defaultFinishFor,
  type CardFinishOption,
} from "@/lib/printings/available-finishes";
import { fetchPrintingFinishes, fetchPrintingSearch } from "@/lib/search-client";

type Candidate = {
  id: string;
  suggestedName: string | null;
  suggestedPrintingId: string | null;
  recognition: ScanRecognition;
};

type SearchResult = {
  id: string;
  name: string;
  setCode: string;
  setName: string;
  imgUrl: string | null;
  cardType?: string | null;
  riftboundId?: string | null;
  collectorNumber?: number | null;
};

/** Impressão escolhida à mão (na pesquisa ou entre as sugestões). */
type PickedPrinting = {
  id: string;
  name: string;
  detail: string;
  imgUrl: string | null;
  cardType?: string | null;
};

function fromSearchResult(hit: SearchResult): PickedPrinting {
  return {
    id: hit.id,
    name: hit.name,
    detail: hit.riftboundId
      ? formatCollectorLabel(hit.riftboundId)
      : searchSuggestionDetail({
          setCode: hit.setCode,
          setName: hit.setName,
          collectorNumber: hit.collectorNumber,
          riftboundId: hit.riftboundId,
        }),
    imgUrl: hit.imgUrl,
    cardType: hit.cardType ?? null,
  };
}

function fromSuggestion(suggestion: ScanSuggestion): PickedPrinting {
  return {
    id: suggestion.printingId,
    name: suggestion.cardName,
    detail: formatCollectorLabel(suggestion.riftboundId),
    imgUrl: suggestion.imgUrl,
    cardType: suggestion.cardType,
  };
}

const MIN_FILES_GALLERY = 2;
const MIN_FILES_CAMERA = 1;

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
  const [selections, setSelections] = useState<Record<string, ConfirmRowSelection>>(
    {},
  );
  const [confirmSuccess, setConfirmSuccess] = useState<{
    added: number;
    skipped: number;
  } | null>(null);
  const [searchResults, setSearchResults] = useState<
    Record<string, SearchResult[]>
  >({});
  const [searchDraft, setSearchDraft] = useState<Record<string, string>>({});
  const [pickedById, setPickedById] = useState<Record<string, PickedPrinting>>({});
  const [finishesByPrintingId, setFinishesByPrintingId] = useState<
    Record<string, CardFinishOption[]>
  >({});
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
  const maxFilesForMode =
    inputMode === "table" ? MAX_MESA_BATCH : MAX_LIVE_BATCH;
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
    setConfirmSuccess(null);
    setFinishesByPrintingId({});
  }

  function patchSelection(
    candidateId: string,
    patch: Partial<ConfirmRowSelection>,
  ) {
    setSelections((prev) => {
      const cur = prev[candidateId];
      const defaults: ConfirmRowSelection = {
        quantity: 1,
        finish: "normal",
        correcting: false,
        validated: false,
      };
      return {
        ...prev,
        [candidateId]: { ...defaults, ...cur, ...patch },
      };
    });
  }

  function scanAnotherAfterSuccess() {
    setConfirmSuccess(null);
    setFiles([]);
    setMesaOverviewUrl(null);
    resetConfirmStep();
    setMessage(null);
    setMessageIsError(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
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
      const cap = inputMode === "table" ? MAX_MESA_BATCH : MAX_LIVE_BATCH;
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
      const extracted = await extractCardsFromPhoto(photo);
      setStatus("A confirmar a orientação das cartas…");
      const { orientCardFilesByRulesText } = await import("@/lib/scan/ocr-browser");
      const cards = await orientCardFilesByRulesText(extracted.cards);
      const overview = extracted.overview;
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

  function setStatus(text: string, isError = false) {
    setMessage(text);
    setMessageIsError(isError);
  }

  async function startSession() {
    if (!fileCountValid) {
      setStatus(
        inputMode === "camera"
          ? `Captura entre ${MIN_FILES_CAMERA} e ${MAX_LIVE_BATCH} cartas antes de analisar.`
          : `Escolhe entre ${MIN_FILES_GALLERY} e ${MAX_LIVE_BATCH} fotos ou ficheiros de imagem.`,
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
        const { orientCardFilesByRulesText } = await import("@/lib/scan/ocr-browser");
        const straightened: File[] = [];
        for (const file of files) {
          straightened.push(await straightenSingleCardPhoto(file));
        }
        setStatus("A confirmar a orientação das cartas…");
        batch = await orientCardFilesByRulesText(straightened);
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

      setStatus("A preparar as imagens para análise…");
      const { encodeScanUploadFile } = await import("@/lib/scan/scan-upload-browser");
      const dataUrlBudget = scanUploadDataUrlBudget(batch.length);
      const images: {
        dataUrl: string;
        mimeType: string;
        ocr: ScanOcrReading | undefined;
      }[] = [];
      for (let i = 0; i < batch.length; i++) {
        const encoded = await encodeScanUploadFile(batch[i], dataUrlBudget);
        images.push({
          dataUrl: encoded.dataUrl,
          mimeType: encoded.mimeType,
          ocr: readings[i],
        });
      }

      const body = scanSessionRequestBody(images);
      if (scanSessionBodyExceedsSafeLimit(body)) {
        setStatus(
          "O lote ficou demasiado grande para o servidor. Remove algumas cartas e tenta analisar outra vez.",
          true,
        );
        return;
      }

      const res = await fetch("/api/scan/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
      });
      const bodyText = await res.text();
      const parsed = parseScanApiJson(bodyText);
      const data = (parsed ?? {}) as {
        sessionId?: string;
        candidates?: Candidate[];
        finishesByPrintingId?: Record<string, CardFinishOption[]>;
        error?: string;
      };
      if (!res.ok || !data.sessionId || !data.candidates) {
        setStatus(
          scanAnalyzeFailureMessage({
            status: res.status,
            bodyText,
            parsed,
          }),
          true,
        );
        return;
      }
      setSessionId(data.sessionId);
      setCandidates(data.candidates);
      const finishesMap = data.finishesByPrintingId ?? {};
      if (Object.keys(finishesMap).length > 0) {
        setFinishesByPrintingId(finishesMap);
      }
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
        const pid = accepted ? (printingId ?? undefined) : undefined;
        const finishOptions = pid ? finishesMap[pid] : undefined;
        initial[c.id] = {
          printingId: pid,
          quantity: 1,
          skip: kind === "empty",
          finish: defaultFinishFor(finishOptions),
          correcting: false,
          validated: Boolean(pid && isTrustedRecognition(kind)),
        };
        if (kind === "uncertain" && cardName) {
          draft[c.id] = cardName;
        }
      }
      setSelections(initial);
      setSearchDraft(draft);
      setSearchResults({});
      setMessage(null);
      setMessageIsError(false);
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

  async function pickPrinting(candidateId: string, printing: PickedPrinting) {
    let finishes = finishesByPrintingId[printing.id];
    if (!finishes) {
      const extra = await fetchPrintingFinishes([printing.id]);
      if (Object.keys(extra).length > 0) {
        setFinishesByPrintingId((prev) => ({ ...prev, ...extra }));
        finishes = extra[printing.id];
      }
    }
    patchSelection(candidateId, {
      printingId: printing.id,
      skip: false,
      correcting: false,
      validated: true,
      finish: defaultFinishFor(finishes),
    });
    setPickedById((prev) => ({ ...prev, [candidateId]: printing }));
    setSearchResults((prev) => ({ ...prev, [candidateId]: [] }));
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

    const gate = canConfirmBatch(candidates, selections);
    if (!gate.ok) {
      setStatus(gate.message ?? "Confirma todas as cartas antes de adicionar.", true);
      return;
    }

    const items = candidates.map((c) => {
      const sel = selections[c.id];
      const ready = isRowReadyForBatch(c.recognition, sel);
      return {
        candidateId: c.id,
        printingId: sel?.printingId,
        quantity: clampQuantity(sel?.quantity ?? 1),
        finish: sel?.finish ?? "normal",
        skip: Boolean(sel?.skip) || !ready,
      };
    });
    const toAdd = items.filter((i) => i.printingId && !i.skip);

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
      setConfirmSuccess({ added, skipped });
      setMessage(null);
      setMessageIsError(false);
    } catch {
      setStatus("Sem ligação. As tuas selecções foram mantidas — tenta confirmar outra vez.", true);
    } finally {
      setLoading(false);
    }
  }

  const confirming = candidates.length > 0 && !confirmSuccess;

  return (
    <div
      className={`min-w-0 space-y-4 md:space-y-6 ${confirming ? "scan-session-confirming" : ""}`}
    >
      {!confirming ? (
      <div className="hidden rounded-xl border border-brand-teal/30 bg-brand-teal/5 px-4 py-3 text-sm text-foreground md:block">
        O passo de confirmar usa <strong>imagem do catálogo</strong> (quando
        disponível), <strong>número</strong> e <strong>texto</strong> (OCR no
        telemóvel). Cartas duvidosas mostram sugestões — o resto entra no lote
        automaticamente até excluíres ou corrigires.{" "}
        {visionEnabled
          ? "Com OpenAI, fotos muito difíceis podem ainda ter ajuda por visão."
          : "Sem OpenAI, foils ou reflexos podem precisar de pesquisa manual."}
      </div>
      ) : null}

      {!confirming ? (
      <section className="card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-brand-teal">
            {inputMode === "table"
              ? "1. Mesa (até 6 cartas)"
              : `1. Imagens (${minFiles}–${MAX_LIVE_BATCH} cartas)`}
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
              <p className="hidden text-sm text-muted md:block">
                Coloca até 6 cartas nos contornos (2 filas × 3 colunas) e
                fotografa de cima. Não precisam de encaixar na perfeição: cada
                carta é endireitada automaticamente e as células vazias são
                ignoradas.
              </p>
              <div className="scan-live-stage">
                <ScanTableGridCamera
                  disabled={loading || candidates.length > 0}
                  onMesaCapture={(cells) => replaceMesaBatch(cells, "cell")}
                  onError={(text) => setStatus(text, true)}
                />
              </div>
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
            <p className="hidden text-sm text-muted md:block">
              Ideal para abrir boosters: mantém a câmara aberta, captura cada
              carta e analisa o lote quando quiseres (até {MAX_LIVE_BATCH} de cada
              vez).
            </p>
            <div className="scan-live-stage">
              <ScanLiveCamera
                disabled={loading || candidates.length > 0}
                capturesInBatch={files.length}
                maxCaptures={MAX_LIVE_BATCH}
                onCapture={(file) => appendFiles([file])}
                onError={(text) => setStatus(text, true)}
              />
            </div>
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
                JPEG ou PNG · {MIN_FILES_GALLERY}–{MAX_LIVE_BATCH} ficheiros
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
      ) : null}

      <p className="sr-only" role="status" aria-live="polite">
        {message}
      </p>

      {candidates.length > 0 || confirmSuccess ? (
        <ScanConfirmBatch
          batchUnit={batchUnit}
          candidates={candidates}
          previewById={candidatePreviewById}
          selections={selections}
          searchDraft={searchDraft}
          searchResults={searchResults}
          pickedById={pickedById}
          finishesByPrintingId={finishesByPrintingId}
          loading={loading}
          success={confirmSuccess}
          onSelectionChange={patchSelection}
          onSearchChange={onSearchChange}
          onPickPrinting={pickPrinting}
          onConfirm={() => void confirmAll()}
          onScanAnother={scanAnotherAfterSuccess}
          fromSearchResult={fromSearchResult}
          fromSuggestion={fromSuggestion}
        />
      ) : null}

      {message && !confirming && !confirmSuccess ? (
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