/**
 * Preparação do lote de scan para `POST /api/scan/session`.
 *
 * A Vercel rejeita corpos acima de 4,5 MB com 413 em texto simples
 * (`FUNCTION_PAYLOAD_TOO_LARGE`). O cliente enviava cada carta em JPEG
 * qualidade 0,92 (744–1116 px) como data URL; 13 fotos reais da câmara
 * ao vivo ultrapassam esse limite e o ecrã mostrava
 * «Resposta inesperada do servidor.»
 *
 * O OCR já corre no telemóvel e o servidor reduz a carta a 372×519 para
 * a assinatura da arte, por isso o envio pode ser mais leve: largura
 * oficial 744 px e qualidade JPEG adaptativa, com um tecto seguro abaixo
 * do limite da Vercel.
 */

import { MAX_LIVE_BATCH } from "@/lib/scan/batch-limits";

/** Limite por defeito do corpo de um pedido numa função Vercel (4,5 MB). */
export const VERCEL_FUNCTION_BODY_LIMIT_BYTES = 4_500_000;

/**
 * Tecto do JSON enviado pelo Scan. Folga abaixo dos 4,5 MB para o
 * invólucro JSON, as leituras OCR e proxies.
 */
export const SCAN_SESSION_SAFE_BODY_BYTES = 3_800_000;

/** Largura máxima da carta enviada (tamanho oficial; o servidor usa 372 px). */
export const SCAN_UPLOAD_MAX_WIDTH = 744;

/** Largura mínima se a qualidade JPEG sozinha não chegar ao orçamento. */
export const SCAN_UPLOAD_MIN_WIDTH = 496;

/** Qualidades JPEG tentadas, da mais alta para a mais baixa. */
export const SCAN_UPLOAD_JPEG_QUALITIES = [0.82, 0.74, 0.66, 0.58] as const;

/** Larguras tentadas depois de esgotar as qualidades. */
export const SCAN_UPLOAD_WIDTHS = [744, 640, 560, SCAN_UPLOAD_MIN_WIDTH] as const;

export type ScanUploadAttempt = {
  maxWidth: number;
  quality: number;
};

export type ScanUploadImage = {
  dataUrl: string;
  mimeType: string;
  ocr?: unknown;
};

/** Tentativas de compressão, da melhor qualidade para a mais leve. */
export function scanUploadAttempts(): ScanUploadAttempt[] {
  const attempts: ScanUploadAttempt[] = [];
  for (const maxWidth of SCAN_UPLOAD_WIDTHS) {
    for (const quality of SCAN_UPLOAD_JPEG_QUALITIES) {
      attempts.push({ maxWidth, quality });
    }
  }
  return attempts;
}

/** Orçamento de caracteres do data URL de cada carta, conforme o tamanho do lote. */
export function scanUploadDataUrlBudget(imageCount: number): number {
  const count = Math.min(MAX_LIVE_BATCH, Math.max(1, Math.round(imageCount)));
  const overhead = 2_048 + count * 512;
  return Math.floor((SCAN_SESSION_SAFE_BODY_BYTES - overhead) / count);
}

/** Escala a imagem para caber em `maxWidth` × altura oficial, sem ampliar. */
export function fitScanUploadSize(
  srcWidth: number,
  srcHeight: number,
  maxWidth: number,
): { width: number; height: number } {
  const width = Math.max(1, Math.round(srcWidth));
  const height = Math.max(1, Math.round(srcHeight));
  const cap = Math.max(1, Math.round(maxWidth));
  const maxHeight = Math.round(cap / (744 / 1039));
  const scale = Math.min(1, cap / width, maxHeight / height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

export function scanSessionRequestBody(images: ScanUploadImage[]): string {
  return JSON.stringify({ images });
}

export function scanSessionBodyExceedsSafeLimit(body: string): boolean {
  return utf8ByteLength(body) > SCAN_SESSION_SAFE_BODY_BYTES;
}

type ScanApiErrorBody = {
  error?: unknown;
};

/**
 * Mensagem em português para o ecrã Analisar, incluindo respostas que
 * não são JSON (413 da Vercel, HTML de login, 504).
 */
export function scanAnalyzeFailureMessage(input: {
  status: number;
  bodyText: string;
  parsed: ScanApiErrorBody | null;
}): string {
  const raw = input.bodyText;
  if (
    input.status === 413 ||
    raw.includes("FUNCTION_PAYLOAD_TOO_LARGE") ||
    raw.includes("Request Entity Too Large")
  ) {
    return "O lote ficou demasiado grande para o servidor. Remove algumas cartas e tenta analisar outra vez.";
  }
  if (input.status === 401 || input.status === 403) {
    return "A sessão expirou ou não tens acesso. Entra outra vez e volta a analisar.";
  }
  if (input.status === 504 || input.status === 502 || input.status === 503) {
    return "O servidor demorou demasiado ou está indisponível. Tenta analisar outra vez.";
  }
  const apiError = input.parsed?.error;
  if (typeof apiError === "string" && apiError.trim()) {
    if (apiError === "Unauthorized") {
      return "A sessão expirou ou não tens acesso. Entra outra vez e volta a analisar.";
    }
    if (apiError === "Invalid JSON" || apiError === "Invalid request") {
      return "O pedido de análise não foi aceite. Tenta analisar outra vez.";
    }
    return apiError;
  }
  if (!input.parsed) {
    return "O servidor devolveu uma resposta inesperada. Tenta analisar outra vez.";
  }
  return "Falha ao analisar as imagens.";
}

export function parseScanApiJson(bodyText: string): ScanApiErrorBody | null {
  try {
    const value: unknown = JSON.parse(bodyText);
    if (value && typeof value === "object") {
      return value as ScanApiErrorBody;
    }
    return null;
  } catch {
    return null;
  }
}
