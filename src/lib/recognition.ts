import {
  type CardMatch,
  type CardMatchKind,
  type CatalogIndex,
  resolveCardMatch,
  resolveNameCandidates,
  type ScanOcrReading,
} from "@/lib/scan/card-match";
import { getCatalogIndex } from "@/lib/scan/catalog-index-server";
import { recognizeCardFromImage } from "@/lib/vision";

/** Valor guardado em `scan_candidates.recognition_source`. */
export type RecognitionSource = "ocr_number" | "ocr_name" | "openai" | "empty" | "none";

export type ScanRecognition = {
  kind: CardMatchKind;
  source: RecognitionSource;
  confidence: number;
  printingId: string | null;
  cardName: string | null;
  setCode: string | null;
  riftboundId: string | null;
  imgUrl: string | null;
  otherPrintings: number;
};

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
    otherPrintings: match.otherPrintings,
  };
}

const KIND_RANK: Record<CardMatchKind, number> = {
  number: 4,
  name: 3,
  uncertain: 2,
  none: 1,
  empty: 0,
};

/**
 * Reconhece uma carta a partir das leituras OCR feitas no browser (número de
 * coleção primeiro, depois nome com confiança). Quando o OCR não chega a uma
 * correspondência segura e a célula não parece vazia, tenta a visão OpenAI
 * (se configurada), sujeita aos mesmos limiares.
 */
export async function recognizeScanImage(input: {
  imageDataUrl: string;
  mimeType: string;
  ocr: ScanOcrReading | null;
}): Promise<ScanRecognition> {
  const index = await getCatalogIndex();
  const fromOcr: CardMatch = input.ocr
    ? resolveCardMatch(index, input.ocr)
    : { kind: "none", card: null, confidence: 0, basis: null, otherPrintings: 0 };

  if (fromOcr.kind === "number" || fromOcr.kind === "name" || fromOcr.kind === "empty") {
    return toRecognition(fromOcr);
  }

  const fromVision = await recognizeWithVision(index, input);
  if (fromVision && KIND_RANK[fromVision.kind] > KIND_RANK[fromOcr.kind]) {
    return toRecognition(fromVision, true);
  }
  return toRecognition(fromOcr);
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
