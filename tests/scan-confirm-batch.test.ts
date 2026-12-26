import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canConfirmBatch,
  computeConfirmStats,
} from "../src/lib/scan/confirm-batch-stats";
import type { ScanRecognition } from "../src/lib/recognition";

function rec(kind: ScanRecognition["kind"]): ScanRecognition {
  return {
    kind,
    source: kind === "image" ? "image" : "none",
    printingId: kind === "image" ? "p1" : null,
    cardName: kind === "image" ? "Test" : null,
    setCode: null,
    riftboundId: null,
    imgUrl: null,
    confidence: 0.9,
    alternatives: [],
    otherPrintings: 0,
  };
}

describe("confirm batch stats", () => {
  it("requires validation on recognized cards", () => {
    const candidates = [{ id: "a", recognition: rec("image") }];
    const selections = {
      a: {
        printingId: "p1",
        quantity: 1,
        finish: "normal" as const,
        correcting: false,
        validated: false,
      },
    };
    const stats = computeConfirmStats(candidates, selections);
    assert.equal(stats.ready, 0);
    assert.equal(stats.pending, 1);
    assert.equal(canConfirmBatch(candidates, selections).ok, false);
  });

  it("allows add when every active row is validated", () => {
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
        validated: true,
      },
      b: {
        printingId: "p2",
        quantity: 1,
        finish: "normal" as const,
        correcting: false,
        validated: true,
      },
    };
    const stats = computeConfirmStats(candidates, selections);
    assert.equal(stats.ready, 2);
    assert.equal(stats.totalQty, 3);
    assert.equal(canConfirmBatch(candidates, selections).ok, true);
  });
});