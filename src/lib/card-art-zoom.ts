/**
 * Zoom e deslocação da arte em grande. Os botões − / + e a pinça partilham
 * os mesmos limites; a pinça ancora o ponto médio dos dois dedos.
 */

export const CARD_ART_ZOOM_MIN = 1;
export const CARD_ART_ZOOM_MAX = 3;
export const CARD_ART_ZOOM_STEP = 0.25;
export const CARD_ART_DOUBLE_TAP_ZOOM = 2;

export type Point = { x: number; y: number };
export type Size = { width: number; height: number };
export type Pan = { x: number; y: number };

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) {
    return CARD_ART_ZOOM_MIN;
  }
  return Math.min(CARD_ART_ZOOM_MAX, Math.max(CARD_ART_ZOOM_MIN, zoom));
}

export function stepZoom(current: number, delta: number): number {
  return clampZoom(Math.round((current + delta) * 100) / 100);
}

export function pointerDistance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function pointerMidpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

export function pinchZoomFromDistances(
  startZoom: number,
  startDistance: number,
  currentDistance: number,
): number {
  if (!(startDistance > 0) || !(currentDistance > 0)) {
    return clampZoom(startZoom);
  }
  return clampZoom(startZoom * (currentDistance / startDistance));
}

export function maxPanOffset(content: Size, viewport: Size, zoom: number): Pan {
  const scaledWidth = content.width * zoom;
  const scaledHeight = content.height * zoom;
  return {
    x: Math.max(0, (scaledWidth - viewport.width) / 2),
    y: Math.max(0, (scaledHeight - viewport.height) / 2),
  };
}

export function clampPan(
  pan: Pan,
  content: Size,
  viewport: Size,
  zoom: number,
): Pan {
  if (zoom <= CARD_ART_ZOOM_MIN) {
    return { x: 0, y: 0 };
  }
  const max = maxPanOffset(content, viewport, zoom);
  return {
    x: Math.min(max.x, Math.max(-max.x, pan.x)),
    y: Math.min(max.y, Math.max(-max.y, pan.y)),
  };
}

/**
 * `translate(pan) scale(zoom)` com origem no centro. O conteúdo começa
 * centrado na viewport; o ponto da viewport fica por baixo do mesmo sítio
 * da arte depois de mudar o zoom.
 */
export function zoomAroundViewportPoint(input: {
  currentZoom: number;
  nextZoom: number;
  currentPan: Pan;
  viewportPoint: Point;
  viewport: Size;
  content: Size;
}): { zoom: number; pan: Pan } {
  const currentZoom = clampZoom(input.currentZoom);
  const zoom = clampZoom(input.nextZoom);
  const centerX = input.viewport.width / 2;
  const centerY = input.viewport.height / 2;
  const offsetX =
    (input.viewportPoint.x - centerX - input.currentPan.x) / currentZoom;
  const offsetY =
    (input.viewportPoint.y - centerY - input.currentPan.y) / currentZoom;
  const pan = clampPan(
    {
      x: input.viewportPoint.x - centerX - zoom * offsetX,
      y: input.viewportPoint.y - centerY - zoom * offsetY,
    },
    input.content,
    input.viewport,
    zoom,
  );
  return { zoom, pan };
}

export function pinchTransform(input: {
  startZoom: number;
  startPan: Pan;
  startDistance: number;
  startMid: Point;
  currentDistance: number;
  currentMid: Point;
  viewport: Size;
  content: Size;
}): { zoom: number; pan: Pan } {
  const startZoom = clampZoom(input.startZoom);
  const zoom = pinchZoomFromDistances(
    startZoom,
    input.startDistance,
    input.currentDistance,
  );
  const centerX = input.viewport.width / 2;
  const centerY = input.viewport.height / 2;
  const offsetX = (input.startMid.x - centerX - input.startPan.x) / startZoom;
  const offsetY = (input.startMid.y - centerY - input.startPan.y) / startZoom;
  const pan = clampPan(
    {
      x: input.currentMid.x - centerX - zoom * offsetX,
      y: input.currentMid.y - centerY - zoom * offsetY,
    },
    input.content,
    input.viewport,
    zoom,
  );
  return { zoom, pan };
}

export function panByDelta(
  pan: Pan,
  delta: Point,
  content: Size,
  viewport: Size,
  zoom: number,
): Pan {
  return clampPan(
    { x: pan.x + delta.x, y: pan.y + delta.y },
    content,
    viewport,
    zoom,
  );
}
