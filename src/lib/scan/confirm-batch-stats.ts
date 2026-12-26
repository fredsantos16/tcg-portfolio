import type { ScanRecognition } from "@/lib/recognition";

const TRUSTED_KINDS = new Set<ScanRecognition["kind"]>(["number", "name", "image"]);

export function isTrustedRecognition(kind: ScanRecognition["kind"]): boolean {
  return TRUSTED_KINDS.has(kind);
}

export type ConfirmRowSelectionStats = {
  printingId?: string;
  quantity: number;
  skip?: boolean;
  correcting: boolean;
  validated: boolean;
};

export type ConfirmBatchStats = {
  /** Cartas no lote (não ignoradas, não vazias). */
  active: number;
  /** Falta impressão ou confirmação. */
  pending: number;
  /** Prontas a adicionar. */
  ready: number;
  totalQty: number;
};

function rowNeedsPrinting(
  recognition: ScanRecognition,
  selection: ConfirmRowSelectionStats | undefined,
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

function rowNeedsValidation(
  recognition: ScanRecognition,
  selection: ConfirmRowSelectionStats | undefined,
): boolean {
  if (TRUSTED_KINDS.has(recognition.kind)) {
    return false;
  }
  if (selection?.skip || recognition.kind === "empty" || !selection?.printingId) {
    return false;
  }
  if (rowNeedsPrinting(recognition, selection)) {
    return false;
  }
  return !selection.validated;
}

export function computeConfirmStats(
  candidates: { id: string; recognition: ScanRecognition }[],
  selections: Record<string, ConfirmRowSelectionStats>,
): ConfirmBatchStats {
  let active = 0;
  let pending = 0;
  let ready = 0;
  let totalQty = 0;
  for (const c of candidates) {
    const sel = selections[c.id];
    if (sel?.skip || c.recognition.kind === "empty") {
      continue;
    }
    active += 1;
    if (rowNeedsPrinting(c.recognition, sel) || rowNeedsValidation(c.recognition, sel)) {
      pending += 1;
      continue;
    }
    if (sel?.printingId) {
      ready += 1;
      totalQty += sel.quantity;
    }
  }
  return { active, pending, ready, totalQty };
}

export function isRowReadyForBatch(
  recognition: ScanRecognition,
  selection: ConfirmRowSelectionStats | undefined,
): boolean {
  if (selection?.skip || recognition.kind === "empty") {
    return false;
  }
  if (!selection?.printingId) {
    return false;
  }
  if (rowNeedsPrinting(recognition, selection) || rowNeedsValidation(recognition, selection)) {
    return false;
  }
  return true;
}

export function canConfirmBatch(
  candidates: { id: string; recognition: ScanRecognition }[],
  selections: Record<string, ConfirmRowSelectionStats>,
): { ok: boolean; partial?: boolean; message?: string } {
  const stats = computeConfirmStats(candidates, selections);
  if (stats.active === 0) {
    return { ok: false, message: "Não há cartas para adicionar." };
  }
  if (stats.ready === 0) {
    return { ok: false, message: "Resolve ou ignora as cartas em falta." };
  }
  if (stats.pending > 0) {
    return {
      ok: true,
      partial: true,
      message: `${stats.pending} ${stats.pending === 1 ? "carta fica" : "cartas ficam"} de fora até resolveres ou ignorares.`,
    };
  }
  return { ok: true };
}