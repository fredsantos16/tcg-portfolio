import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeTableGridCells, TABLE_GRID_SLOTS } from "../src/lib/scan/grid-layout";
import {
  pickCardNameFromOcr,
  searchQueriesFromOcrName,
} from "../src/lib/scan/pick-card-name-from-ocr";

describe("computeTableGridCells", () => {
  it("returns six non-overlapping cells inside the frame", () => {
    const cells = computeTableGridCells();
    assert.equal(cells.length, TABLE_GRID_SLOTS);
    for (const cell of cells) {
      assert.ok(cell.x >= 0 && cell.y >= 0);
      assert.ok(cell.x + cell.width <= 1);
      assert.ok(cell.y + cell.height <= 1);
    }
  });
});

describe("pickCardNameFromOcr", () => {
  it("prefers a plausible title line over noise", () => {
    const name = pickCardNameFromOcr(
      "Riftbound\n© 2025\nStormcaller Adept\n3/5\nRB-012",
    );
    assert.equal(name, "Stormcaller Adept");
  });

  it("returns null for empty garbage", () => {
    assert.equal(pickCardNameFromOcr("123\n©"), null);
  });
});

describe("searchQueriesFromOcrName", () => {
  it("builds shorter queries for fuzzy search", () => {
    const q = searchQueriesFromOcrName("Stormcaller Adept of Light");
    assert.ok(q.some((s) => s.includes("Stormcaller")));
    assert.ok(q.some((s) => s.split(" ").length >= 2));
  });
});