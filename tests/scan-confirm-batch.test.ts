import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canConfirmBatch,
  computeConfirmStats,
  isTrustedRecognition,
} from "../src/lib/scan/confirm-batch-stats";
import { defaultFinishFor } from "../src/lib/printings/available-finishes";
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
    cardType: null,
    confidence: 0.9,
    alternatives: [],
    otherPrintings: 0,
  };
}

describe("confirm batch stats", () => {
  it("trusted kinds skip per-card validation", () => {
    assert.equal(isTrustedRecognition("image"), true);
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
    assert.equal(stats.ready, 1);
    assert.equal(canConfirmBatch(candidates, selections).ok, true);
  });

  it("allows partial batch while uncertain rows lack a pick", () => {
    const candidates = [
      { id: "a", recognition: rec("image") },
      { id: "b", recognition: rec("uncertain") },
    ];
    const selections = {
      a: {
        printingId: "p1",
        quantity: 1,
        finish: "normal" as const,
        correcting: false,
        validated: false,
      },
      b: {
        quantity: 1,
        finish: "normal" as const,
        correcting: false,
        validated: false,
      },
    };
    const gate = canConfirmBatch(candidates, selections);
    assert.equal(gate.ok, true);
    assert.equal(gate.partial, true);
    assert.equal(computeConfirmStats(candidates, selections).ready, 1);
  });

  it("allows full batch when every active row is resolved", () => {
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
        validated: false,
      },
      b: {
        printingId: "p2",
        quantity: 1,
        finish: "normal" as const,
        correcting: false,
        validated: true,
      },
    };
    const gate = canConfirmBatch(candidates, selections);
    assert.equal(gate.ok, true);
    assert.equal(gate.partial, undefined);
  });
});

describe("defaultFinishFor", () => {
  it("picks foil when it is the only priced finish", () => {
    assert.equal(defaultFinishFor(["foil"]), "foil");
  });

  it("prefers foil default when catalog is foil-only", () => {
    assert.equal(defaultFinishFor(["foil"]), "foil");
    assert.equal(defaultFinishFor(["normal", "foil"]), "normal");
  });
});