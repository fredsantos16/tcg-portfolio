import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  CARD_ART_ZOOM_MAX,
  CARD_ART_ZOOM_MIN,
  clampPan,
  clampZoom,
  panByDelta,
  pinchTransform,
  pinchZoomFromDistances,
  pointerDistance,
  pointerMidpoint,
  stepZoom,
  zoomAroundViewportPoint,
} from "../src/lib/card-art-zoom";

test("o zoom fica entre 100% e 300%", () => {
  assert.equal(clampZoom(0.2), CARD_ART_ZOOM_MIN);
  assert.equal(clampZoom(1), 1);
  assert.equal(clampZoom(2.4), 2.4);
  assert.equal(clampZoom(9), CARD_ART_ZOOM_MAX);
  assert.equal(clampZoom(Number.NaN), CARD_ART_ZOOM_MIN);
  assert.equal(stepZoom(1, 0.25), 1.25);
  assert.equal(stepZoom(3, 0.25), 3);
  assert.equal(stepZoom(1, -0.25), 1);
});

test("a pinça escala o zoom pela distância entre os dois pontos", () => {
  assert.equal(pointerDistance({ x: 0, y: 0 }, { x: 3, y: 4 }), 5);
  assert.deepEqual(pointerMidpoint({ x: 0, y: 0 }, { x: 10, y: 4 }), {
    x: 5,
    y: 2,
  });
  assert.equal(pinchZoomFromDistances(1, 100, 200), 2);
  assert.equal(pinchZoomFromDistances(2, 80, 40), 1);
  assert.equal(pinchZoomFromDistances(2, 50, 200), CARD_ART_ZOOM_MAX);
  assert.equal(pinchZoomFromDistances(1.5, 0, 40), 1.5);
});

test("a deslocação só existe com zoom e não deixa a arte sair da moldura", () => {
  const content = { width: 200, height: 280 };
  const viewport = { width: 240, height: 320 };

  assert.deepEqual(clampPan({ x: 40, y: -20 }, content, viewport, 1), {
    x: 0,
    y: 0,
  });

  const zoomed = clampPan({ x: 400, y: -400 }, content, viewport, 2);
  assert.equal(zoomed.x, 80);
  assert.equal(zoomed.y, -120);

  assert.deepEqual(
    panByDelta({ x: 10, y: 10 }, { x: 5, y: -3 }, content, viewport, 2),
    { x: 15, y: 7 },
  );
});

test("o zoom ancora o ponto da viewport e a pinça segue o ponto médio", () => {
  const content = { width: 200, height: 200 };
  const viewport = { width: 200, height: 200 };
  const aroundCorner = zoomAroundViewportPoint({
    currentZoom: 1,
    nextZoom: 2,
    currentPan: { x: 0, y: 0 },
    viewportPoint: { x: 150, y: 150 },
    viewport,
    content,
  });
  assert.equal(aroundCorner.zoom, 2);
  assert.equal(aroundCorner.pan.x, -50);
  assert.equal(aroundCorner.pan.y, -50);

  const pinched = pinchTransform({
    startZoom: 1,
    startPan: { x: 0, y: 0 },
    startDistance: 40,
    startMid: { x: 100, y: 100 },
    currentDistance: 80,
    currentMid: { x: 100, y: 100 },
    viewport,
    content,
  });
  assert.equal(pinched.zoom, 2);
  assert.deepEqual(pinched.pan, { x: 0, y: 0 });
});

test("os diálogos da carta e da arte não desenham o anel de foco do browser", () => {
  const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
  assert.match(
    css,
    /\.card-detail-dialog:focus,\s*\.card-detail-dialog:focus-visible,\s*\.card-art-lightbox-dialog:focus,\s*\.card-art-lightbox-dialog:focus-visible\s*\{\s*outline:\s*none;/,
  );
  assert.match(css, /\.card-art-lightbox-viewport\s*\{[^}]*touch-action:\s*none;/);

  const detail = readFileSync(
    new URL("../src/components/collection-card-detail.tsx", import.meta.url),
    "utf8",
  );
  assert.match(detail, /tabIndex=\{-1\}/);
  assert.match(detail, /dialog\.focus\(/);

  const lightbox = readFileSync(
    new URL("../src/components/card-art-lightbox.tsx", import.meta.url),
    "utf8",
  );
  assert.match(lightbox, /tabIndex=\{-1\}/);
  assert.match(lightbox, /pinchTransform/);
  assert.match(lightbox, /touch-action:\s*none|card-art-lightbox-viewport/);
});
