import { getDb } from "@/db";
import { matchPrintingFromText } from "@/lib/scan/match-printing-from-text";
import { recognizeCardFromImage } from "@/lib/vision";

export type ScanSuggestion = {
  cardName: string;
  printingId?: string | null;
  source: "ocr" | "openai" | "manual";
};

export async function suggestCardForScanImage(input: {
  imageDataUrl: string;
  mimeType: string;
  ocrHint?: string | null;
}): Promise<ScanSuggestion[]> {
  const db = getDb();

  if (input.ocrHint?.trim()) {
    const match = await matchPrintingFromText(db, input.ocrHint);
    if (match) {
      return [
        {
          cardName: match.suggestedName,
          printingId: match.printingId,
          source: "ocr",
        },
      ];
    }
    const name =
      input.ocrHint.trim().length > 120
        ? input.ocrHint.trim().slice(0, 120)
        : input.ocrHint.trim();
    return [{ cardName: name, printingId: null, source: "ocr" }];
  }

  const vision = await recognizeCardFromImage(
    input.imageDataUrl,
    input.mimeType,
  );
  if (vision.length > 0) {
    const top = vision[0];
    let printingId: string | null = null;
    if (top.cardName) {
      const match = await matchPrintingFromText(db, top.cardName);
      printingId = match?.printingId ?? null;
    }
    return [
      {
        cardName: top.cardName,
        printingId,
        source: top.source === "openai" ? "openai" : "manual",
      },
    ];
  }

  return [];
}