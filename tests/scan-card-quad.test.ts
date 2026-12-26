import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  cardPointToImage,
  expandInnerFrameToCard,
  INNER_FRAME_INSETS,
  isPlausibleCardQuad,
  orderQuadCorners,
  type Point,
  type Quad,
  quadArea,
  quadSize,
  rotatedRectCorners,
  selectCardQuads,
  sortQuadsReadingOrder,
  splitBlobIntoCards,
} from "../src/lib/scan/card-quad";
import { CARD_ASPECT_RATIO } from "../src/lib/scan/grid-layout";
import { expandPixelRect } from "../src/lib/scan/preview-mapping";

function rect(x: number, y: number, w: number, h: number): Quad {
  return [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ];
}

function cardAt(x: number, y: number, w: number): Quad {
  return rect(x, y, w, w / CARD_ASPECT_RATIO);
}

function close(a: Point, b: Point, tol = 1e-6) {
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < tol, `${JSON.stringify(a)} ≉ ${JSON.stringify(b)}`);
}

describe("orderQuadCorners", () => {
  it("orders shuffled corners clockwise from top-left", () => {
    const q = orderQuadCorners([
      { x: 100, y: 140 },
      { x: 0, y: 0 },
      { x: 0, y: 140 },
      { x: 100, y: 0 },
    ]);
    assert.deepEqual(q, rect(0, 0, 100, 140));
  });

  it("puts a short side on top when the card lies sideways", () => {
    const q = orderQuadCorners(rect(0, 0, 140, 100));
    const { width, height } = quadSize(q);
    assert.ok(width < height);
  });
});

describe("isPlausibleCardQuad", () => {
  it("accepts a card-shaped rectangle and mild perspective", () => {
    assert.ok(isPlausibleCardQuad(cardAt(0, 0, 300)));
    const keystone: Quad = [
      { x: 10, y: 0 },
      { x: 290, y: 0 },
      { x: 300, y: 419 },
      { x: 0, y: 419 },
    ];
    assert.ok(isPlausibleCardQuad(keystone));
  });

  it("rejects squares, long strips and skewed shapes", () => {
    assert.ok(!isPlausibleCardQuad(rect(0, 0, 300, 300)));
    assert.ok(!isPlausibleCardQuad(rect(0, 0, 100, 400)));
    const skewed: Quad = [
      { x: 230, y: 0 },
      { x: 530, y: 0 },
      { x: 300, y: 419 },
      { x: 0, y: 419 },
    ];
    assert.ok(!isPlausibleCardQuad(skewed));
  });

  it("rejects the rules text box and the art window of a card", () => {
    // Medidas numa carta oficial de 744×1039 px.
    const textBox = orderQuadCorners(rect(0, 0, 647, 300));
    const artWindow = orderQuadCorners(rect(0, 0, 647, 518));
    assert.ok(!isPlausibleCardQuad(textBox));
    assert.ok(!isPlausibleCardQuad(artWindow));
  });
});

describe("expandInnerFrameToCard", () => {
  it("recovers the outer card from the inner gold frame", () => {
    const card = cardAt(100, 50, 372);
    const inner: Quad = [
      cardPointToImage(card, { x: INNER_FRAME_INSETS.left, y: INNER_FRAME_INSETS.top }),
      cardPointToImage(card, { x: 1 - INNER_FRAME_INSETS.right, y: INNER_FRAME_INSETS.top }),
      cardPointToImage(card, { x: 1 - INNER_FRAME_INSETS.right, y: 1 - INNER_FRAME_INSETS.bottom }),
      cardPointToImage(card, { x: INNER_FRAME_INSETS.left, y: 1 - INNER_FRAME_INSETS.bottom }),
    ];
    expandInnerFrameToCard(inner).forEach((p, i) => close(p, card[i], 1e-6));
  });
});

describe("splitBlobIntoCards", () => {
  it("splits three touching cards in a row", () => {
    const w = 200;
    const h = w / CARD_ASPECT_RATIO;
    const cells = splitBlobIntoCards(rect(0, 0, 3 * w, h));
    assert.equal(cells?.length, 3);
    for (const cell of cells ?? []) {
      assert.ok(Math.abs(quadArea(cell) - w * h) < 1);
    }
  });

  it("splits a touching 2×3 grid", () => {
    const w = 200;
    const h = w / CARD_ASPECT_RATIO;
    assert.equal(splitBlobIntoCards(rect(0, 0, 3 * w, 2 * h))?.length, 6);
  });

  it("returns null for shapes that are not a grid of cards", () => {
    assert.equal(splitBlobIntoCards(rect(0, 0, 500, 300)), null);
  });
});

describe("selectCardQuads", () => {
  it("between nested contours keeps the better-scored one, the larger on a tie", () => {
    const outer = cardAt(0, 0, 300);
    const inner = cardAt(18, 18, 264);
    assert.deepEqual(
      selectCardQuads(
        [
          { quad: inner, score: 2 },
          { quad: outer, score: 2 },
        ],
        6,
      ),
      [outer],
    );
    assert.deepEqual(
      selectCardQuads(
        [
          { quad: inner, score: 3 },
          { quad: outer, score: 2 },
        ],
        6,
      ),
      [inner],
    );
  });

  it("prefers a tight, well-scored card over a bigger card-plus-shadow contour", () => {
    const card = cardAt(40, 40, 300);
    const cardPlusShadow = cardAt(0, 0, 360);
    assert.deepEqual(
      selectCardQuads(
        [
          { quad: cardPlusShadow, score: 1.8 },
          { quad: card, score: 3.1 },
        ],
        6,
      ),
      [card],
    );
  });

  it("between near-identical contours (a corner stretched by a crease) only a near-tie favours the larger", () => {
    const card = cardAt(20, 20, 300);
    const stretched: Quad = [{ x: 4, y: 14 }, card[1], card[2], card[3]];
    assert.deepEqual(
      selectCardQuads(
        [
          { quad: card, score: 3.2 },
          { quad: stretched, score: 2.8 },
        ],
        6,
      ),
      [card],
    );
    assert.deepEqual(
      selectCardQuads(
        [
          { quad: card, score: 3.2 },
          { quad: stretched, score: 3.1 },
        ],
        6,
      ),
      [stretched],
    );
  });

  it("drops a large contour that contains several cards (a mat or a group)", () => {
    const a = cardAt(20, 20, 200);
    const b = cardAt(260, 20, 200);
    const mat = cardAt(0, 0, 480);
    const kept = selectCardQuads(
      [
        { quad: mat, score: 5 },
        { quad: a, score: 2 },
        { quad: b, score: 2 },
      ],
      6,
    );
    assert.equal(kept.length, 2);
    assert.ok(!kept.includes(mat));
  });
});

describe("sortQuadsReadingOrder", () => {
  it("reads row by row, left to right, tolerating small vertical offsets", () => {
    const quads = [
      cardAt(400, 330, 100),
      cardAt(0, 10, 100),
      cardAt(200, 0, 100),
      cardAt(10, 320, 100),
    ];
    const order = sortQuadsReadingOrder(quads).map((q) => q[0]);
    assert.deepEqual(order, [quads[1][0], quads[2][0], quads[3][0], quads[0][0]]);
  });
});

describe("rotatedRectCorners", () => {
  it("returns the four corners of a rotated rectangle", () => {
    const corners = rotatedRectCorners({ x: 0, y: 0 }, { width: 2, height: 4 }, 90);
    const q = orderQuadCorners(corners);
    const { width, height } = quadSize(q);
    assert.ok(Math.abs(width - 2) < 1e-9 && Math.abs(height - 4) < 1e-9);
  });
});

describe("expandPixelRect", () => {
  it("adds a margin and reports where the original sits inside", () => {
    const { outer, inner } = expandPixelRect({ sx: 100, sy: 100, sw: 200, sh: 280 }, 0.15, {
      width: 1000,
      height: 1000,
    });
    assert.deepEqual(outer, { sx: 70, sy: 58, sw: 260, sh: 364 });
    assert.deepEqual(inner, { sx: 30, sy: 42, sw: 200, sh: 280 });
  });

  it("clamps at the edges of the frame", () => {
    const { outer, inner } = expandPixelRect({ sx: 0, sy: 10, sw: 200, sh: 280 }, 0.15, {
      width: 220,
      height: 300,
    });
    assert.deepEqual(outer, { sx: 0, sy: 0, sw: 220, sh: 300 });
    assert.deepEqual(inner, { sx: 0, sy: 10, sw: 200, sh: 280 });
  });
});
