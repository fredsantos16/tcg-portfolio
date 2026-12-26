import type { ScanRecognition } from "@/lib/recognition";

const AUTO_KINDS = new Set<ScanRecognition["kind"]>(["number", "name", "image"]);

export type ConfirmRowSelectionStats = {
  printingId?: string;
  quantity: number;
  skip?: boolean;
  correcting: boolean;
  included: boolean;
};

export type ConfirmBatchStats = {
  recognized: number;
  review: number;
  included: number;
  totalQty: number;
  excluded: number;
};

function needsAttention(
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

export function computeConfirmStats(
  candidates: { id: string; recognition: ScanRecognition }[],
  selections: Record<string, ConfirmRowSelectionStats>,
): ConfirmBatchStats {
  let recognized = 0;
  let review = 0;
  let included = 0;
  let totalQty = 0;
  let excluded = 0;
  for (const c of candidates) {
    const sel = selections[c.id];
    if (sel?.skip || c.recognition.kind === "empty") {
      continue;
    }
    if (AUTO_KINDS.has(c.recognition.kind)) {
      recognized += 1;
    }
    if (needsAttention(c.recognition, sel)) {
      review += 1;
    }
    if (sel?.printingId && sel.included && !sel.skip) {
      included += 1;
      totalQty += sel.quantity;
    } else if (sel?.printingId && !sel.included) {
      excluded += 1;
    }
  }
  return { recognized, review, included, totalQty, excluded };
}