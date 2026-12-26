import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeConfirmStats } from "../src/lib/scan/confirm-batch-stats";
import type { ScanRecognition } from "../src/lib/recognition";

function rec(kind: ScanRecognition["kind"]): ScanRecognition {
  return {
    kind,
    printingId: kind === "image" ? "p1" : null,
    cardName: kind === "image" ? "Test" : null,
    setCode: null,
    riftboundId: null,
    imgUrl: null,
    confidence: 0.9,
    alternatives: [],
    otherPrintings: 0,
    source: kind === "image" ? "image" : "none",
  };
}

describe("computeConfirmStats", () => {
  it("counts included rows with printingId and included flag", () => {
    const candidates = [
      { id: "a", recognition: rec("image") },
      { id: "b", recognition: rec("uncertain") },
    ];
    const selections = {
      a: {
        printingId: "p1",
        quantity: 2,
        finish: "normal" as const,
        correcting: false,
        collapsed: false,
        included: true,
      },
      b: {
        quantity: 1,
        finish: "normal" as const,
        correcting: false,
        collapsed: false,
        included: false,
      },
    };
    const stats = computeConfirmStats(candidates, selections);
    assert.equal(stats.recognized, 1);
    assert.equal(stats.review, 1);
    assert.equal(stats.included, 1);
    assert.equal(stats.totalQty, 2);
  });
});