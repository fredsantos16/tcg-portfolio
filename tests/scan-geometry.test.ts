import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CARD_ASPECT_RATIO,
  computeCardGuideLayout,
  computeSingleCardGuide,
  computeTableGridCells,
  type NormalizedRect,
  SINGLE_CARD_PREVIEW_ASPECT_RATIO,
  TABLE_GRID_SLOTS,
  TABLE_PREVIEW_ASPECT_RATIO,
} from "../src/lib/scan/grid-layout";
import {
  computeObjectFitTransform,
  mapPreviewRectToSource,
  mapRectForStillImage,
} from "../src/lib/scan/preview-mapping";

const close = (actual: number, expected: number, tolerance = 1e-6) =>
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `expected ${actual} ≈ ${expected} (±${tolerance})`,
  );

function overlaps(a: NormalizedRect, b: NormalizedRect): boolean {
  return (
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
  );
}

describe("computeCardGuideLayout", () => {
  it("returns six card-shaped, non-overlapping cells inside the preview box", () => {
    const cells = computeTableGridCells(TABLE_PREVIEW_ASPECT_RATIO);
    assert.equal(cells.length, TABLE_GRID_SLOTS);
    for (const cell of cells) {
      assert.ok(cell.x >= 0 && cell.y >= 0);
      assert.ok(cell.x + cell.width <= 1 + 1e-9);
      assert.ok(cell.y + cell.height <= 1 + 1e-9);
      // Em píxeis da caixa: largura·aspect / altura = proporção da carta.
      close((cell.width * TABLE_PREVIEW_ASPECT_RATIO) / cell.height, CARD_ASPECT_RATIO);
    }
    for (let i = 0; i < cells.length; i++) {
      for (let j = i + 1; j < cells.length; j++) {
        assert.equal(overlaps(cells[i], cells[j]), false, `cells ${i} and ${j} overlap`);
      }
    }
  });

  it("orders cells row-major and centres the grid", () => {
    const cells = computeTableGridCells();
    assert.ok(cells[0].x < cells[1].x && cells[1].x < cells[2].x);
    assert.ok(cells[3].y > cells[0].y);
    const left = cells[0].x;
    const right = 1 - (cells[2].x + cells[2].width);
    const top = cells[0].y;
    const bottom = 1 - (cells[5].y + cells[5].height);
    close(left, right);
    close(top, bottom);
  });

  it("keeps the card aspect in any container shape", () => {
    for (const aspect of [0.5, 0.75, 1, 4 / 3, 16 / 9]) {
      const cells = computeCardGuideLayout({ rows: 2, cols: 3, containerAspectRatio: aspect });
      for (const cell of cells) {
        close((cell.width * aspect) / cell.height, CARD_ASPECT_RATIO);
        assert.ok(cell.x >= 0 && cell.x + cell.width <= 1 + 1e-9);
        assert.ok(cell.y >= 0 && cell.y + cell.height <= 1 + 1e-9);
      }
    }
  });

  it("builds a single centred card guide for the live camera", () => {
    const guide = computeSingleCardGuide(SINGLE_CARD_PREVIEW_ASPECT_RATIO);
    close((guide.width * SINGLE_CARD_PREVIEW_ASPECT_RATIO) / guide.height, CARD_ASPECT_RATIO);
    close(guide.x, 1 - (guide.x + guide.width));
    close(guide.y, 1 - (guide.y + guide.height));
  });

  it("rejects invalid input", () => {
    assert.throws(() => computeCardGuideLayout({ rows: 0, cols: 3, containerAspectRatio: 1 }));
  });
});

describe("computeObjectFitTransform", () => {
  it("matches CSS object-fit: cover for a portrait iPhone stream in a square box", () => {
    const t = computeObjectFitTransform(
      { width: 400, height: 400 },
      { width: 1080, height: 1920 },
      "cover",
    );
    close(t.scale, 400 / 1080);
    close(t.offsetX, 0);
    close(t.offsetY, (400 - 1920 * (400 / 1080)) / 2);
  });

  it("matches object-fit: contain (letterbox)", () => {
    const t = computeObjectFitTransform(
      { width: 400, height: 300 },
      { width: 1920, height: 1080 },
      "contain",
    );
    close(t.scale, 400 / 1920);
    close(t.offsetY, (300 - 1080 * (400 / 1920)) / 2);
  });
});

describe("mapPreviewRectToSource", () => {
  const full: NormalizedRect = { x: 0, y: 0, width: 1, height: 1 };

  it("is the identity when box and source have the same aspect", () => {
    const r = mapPreviewRectToSource(full, { width: 400, height: 300 }, { width: 1600, height: 1200 });
    assert.deepEqual(r, { sx: 0, sy: 0, sw: 1600, sh: 1200 });
  });

  it("maps the visible square of a 9:16 portrait stream (iOS) to the centred band", () => {
    const r = mapPreviewRectToSource(full, { width: 400, height: 400 }, { width: 1080, height: 1920 });
    assert.deepEqual(r, { sx: 0, sy: 420, sw: 1080, sh: 1080 });
  });

  it("maps the visible part of a 16:9 landscape stream with horizontal cropping", () => {
    const r = mapPreviewRectToSource(full, { width: 400, height: 400 }, { width: 1920, height: 1080 });
    assert.deepEqual(r, { sx: 420, sy: 0, sw: 1080, sh: 1080 });
  });

  it("keeps each guide card-shaped in source pixels and inside the visible area", () => {
    const box = { width: 390, height: 390 };
    const source = { width: 2160, height: 3840 };
    const visibleTop = (3840 - 2160) / 2;
    for (const cell of computeTableGridCells()) {
      const r = mapPreviewRectToSource(cell, box, source);
      close(r.sw / r.sh, CARD_ASPECT_RATIO, 0.01);
      assert.ok(r.sy >= visibleTop && r.sy + r.sh <= visibleTop + 2160);
    }
  });

  it("does not reproduce the old bug (fractions applied to the full frame)", () => {
    const box = { width: 400, height: 300 };
    const source = { width: 1080, height: 1920 };
    const rect: NormalizedRect = { x: 0.05, y: 0.05, width: 0.3, height: 0.44 };
    const mapped = mapPreviewRectToSource(rect, box, source);
    const naiveSy = Math.round(rect.y * source.height);
    assert.ok(Math.abs(mapped.sy - naiveSy) > 300, "mapping must account for the cover crop");
    // Topo visível = (1920 − 300/scale)/2 com scale = 400/1080.
    const scale = 400 / 1080;
    close(mapped.sy, Math.round((1920 - 300 / scale) / 2 + (0.05 * 300) / scale), 1);
  });

  it("follows the stream when the phone rotates (dimensions read at capture)", () => {
    const box = { width: 300, height: 400 };
    const guide = computeSingleCardGuide(300 / 400);
    const portrait = mapPreviewRectToSource(guide, box, { width: 1080, height: 1920 });
    const landscape = mapPreviewRectToSource(guide, box, { width: 1920, height: 1080 });
    close(portrait.sw / portrait.sh, CARD_ASPECT_RATIO, 0.01);
    close(landscape.sw / landscape.sh, CARD_ASPECT_RATIO, 0.01);
    assert.notDeepEqual(portrait, landscape);
  });

  it("clamps rectangles that fall outside the source", () => {
    const r = mapPreviewRectToSource(
      { x: -0.2, y: -0.2, width: 1.5, height: 1.5 },
      { width: 100, height: 100 },
      { width: 100, height: 100 },
    );
    assert.deepEqual(r, { sx: 0, sy: 0, sw: 100, sh: 100 });
  });
});

describe("mapRectForStillImage", () => {
  it("treats an uploaded photo as if it were shown in the preview box", () => {
    const r = mapRectForStillImage(
      { x: 0, y: 0, width: 1, height: 1 },
      { width: 3024, height: 4032 },
      1,
    );
    assert.deepEqual(r, { sx: 0, sy: 504, sw: 3024, sh: 3024 });
  });

  it("centre-crops a photo to the card aspect", () => {
    const r = mapRectForStillImage(
      { x: 0, y: 0, width: 1, height: 1 },
      { width: 1000, height: 1000 },
      CARD_ASPECT_RATIO,
    );
    close(r.sw / r.sh, CARD_ASPECT_RATIO, 0.01);
    assert.equal(r.sh, 1000);
  });
});
