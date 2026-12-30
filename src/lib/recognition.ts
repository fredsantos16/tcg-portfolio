import type { ArtFingerprint } from "@/lib/scan/art-fingerprint";
import { queryArtFingerprints } from "@/lib/scan/art-fingerprint-server";
import {
  type CardMatch,
  type CardMatchKind,
  type CatalogCard,
  type CatalogIndex,
  resolveNameCandidates,
  resolveScanMatch,
  type ScanOcrReading,
} from "@/lib/scan/card-match";
import { getCatalogIndex } from "@/lib/scan/catalog-index-server";
import { recognizeCardFromImage } from "@/lib/vision";

/** Valor guardado em `scan_candidates.recognition_source`. */
export type RecognitionSource =
  | "ocr_number"
  | "ocr_name"
  | "image"
  | "openai"
  | "empty"
  | "none";

export type ScanSuggestion = {
  printingId: string;
  cardName: string;
  setCode: string;
  riftboundId: string;
  imgUrl: string | null;
  cardType: string | null;
  confidence: number;
};

export type ScanRecognition = {
  kind: CardMatchKind;
  source: RecognitionSource;
  confidence: number;
  printingId: string | null;
  cardName: string | null;
  setCode: string | null;
  riftboundId: string | null;
  imgUrl: string | null;
  cardType: string | null;
  otherPrintings: number;
  /** Outras cartas possíveis (para o utilizador escolher quando há dúvidas). */
  alternatives: ScanSuggestion[];
};

function toSuggestion(card: CatalogCard, confidence: number): ScanSuggestion {
  return {
    printingId: card.id,
    cardName: card.name,
    setCode: card.setCode,
    riftboundId: card.riftboundId,
    imgUrl: card.imgUrl,
    cardType: card.cardType ?? null,
    confidence,
  };
}

function toRecognition(match: CardMatch, fromVision = false): ScanRecognition {
  const source: RecognitionSource =
    match.kind === "empty"
      ? "empty"
      : !match.card
        ? "none"
        : fromVision
          ? "openai"
          : match.basis === "number"
            ? "ocr_number"
            : match.basis === "image"
              ? "image"
              : "ocr_name";
  return {
    kind: match.kind,
    source,
    confidence: match.confidence,
    printingId: match.card?.id ?? null,
    cardName: match.card?.name ?? null,
    setCode: match.card?.setCode ?? null,
    riftboundId: match.card?.riftboundId ?? null,
    imgUrl: match.card?.imgUrl ?? null,
    cardType: match.card?.cardType ?? null,
    otherPrintings: match.otherPrintings,
    alternatives: match.alternatives.map((s) => toSuggestion(s.card, s.confidence)),
  };
}

const KIND_RANK: Record<CardMatchKind, number> = {
  number: 5,
  name: 4,
  image: 4,
  uncertain: 2,
  none: 1,
  empty: 0,
};

const ACCEPTED_KINDS: ReadonlySet<CardMatchKind> = new Set(["number", "name", "image", "empty"]);

/**
 * Reconhece uma carta a partir das leituras OCR feitas no browser e da
 * comparação da arte com as imagens do catálogo (ver `resolveScanMatch`).
 * Quando nada disso chega a uma correspondência segura e a célula não parece
 * vazia, tenta a visão OpenAI (se configurada), sujeita aos mesmos limiares.
 */
export async function recognizeScanImage(input: {
  imageDataUrl: string;
  mimeType: string;
  ocr: ScanOcrReading | null;
}): Promise<ScanRecognition> {
  const index = await getCatalogIndex();
  const art = index.artCards.length > 0 ? await artFromDataUrl(input.imageDataUrl) : null;
  const match = resolveScanMatch(index, { ocr: input.ocr, art });

  if (ACCEPTED_KINDS.has(match.kind)) {
    return toRecognition(match);
  }

  const fromVision = await recognizeWithVision(index, input);
  if (fromVision && KIND_RANK[fromVision.kind] > KIND_RANK[match.kind]) {
    return toRecognition(fromVision, true);
  }
  return toRecognition(match);
}

const DATA_URL = /^data:image\/[a-z0-9.+-]+;base64,/i;

async function artFromDataUrl(dataUrl: string): Promise<ArtFingerprint[] | null> {
  const header = DATA_URL.exec(dataUrl);
  if (!header) {
    return null;
  }
  try {
    return await queryArtFingerprints(Buffer.from(dataUrl.slice(header[0].length), "base64"));
  } catch {
    // Imagem ilegível: fica o OCR (o resto do lote continua).
    return null;
  }
}

async function recognizeWithVision(
  index: CatalogIndex,
  input: { imageDataUrl: string; mimeType: string },
): Promise<CardMatch | null> {
  let suggestions: Awaited<ReturnType<typeof recognizeCardFromImage>>;
  try {
    suggestions = await recognizeCardFromImage(input.imageDataUrl, input.mimeType);
  } catch {
    // A visão é opcional: uma falha de rede não deve impedir o resto do lote.
    return null;
  }
  if (suggestions.length === 0) {
    return null;
  }
  const match = resolveNameCandidates(
    index,
    suggestions.map((s) => s.cardName),
  );
  return match.kind === "none" ? null : match;
}
