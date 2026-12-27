import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MAX_LIVE_BATCH, MAX_MESA_BATCH } from "@/lib/scan/batch-limits";
import { TABLE_GRID_SLOTS } from "@/lib/scan/grid-layout";

describe("scan batch limits", () => {
  it("mesa alinha com a grelha 2×3", () => {
    assert.equal(MAX_MESA_BATCH, TABLE_GRID_SLOTS);
    assert.equal(MAX_MESA_BATCH, 6);
  });

  it("câmara ao vivo e ficheiros permitem um booster completo", () => {
    assert.equal(MAX_LIVE_BATCH, 14);
    assert.ok(MAX_LIVE_BATCH > MAX_MESA_BATCH);
  });
});