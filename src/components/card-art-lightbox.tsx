"use client";

import { Minus, Plus, X } from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { CardArtImage } from "@/components/card-art-image";
import {
  CARD_ART_DOUBLE_TAP_ZOOM,
  CARD_ART_ZOOM_MAX,
  CARD_ART_ZOOM_MIN,
  CARD_ART_ZOOM_STEP,
  clampPan,
  panByDelta,
  pinchTransform,
  pointerDistance,
  pointerMidpoint,
  stepZoom,
  zoomAroundViewportPoint,
  type Pan,
  type Point,
  type Size,
} from "@/lib/card-art-zoom";

const DOUBLE_TAP_MS = 280;
const DOUBLE_TAP_SLOP_PX = 28;
const TAP_MOVE_SLOP_PX = 10;

type GesturePointer = Point & { id: number };

const controlButtonClass =
  "flex size-10 items-center justify-center rounded-full border border-border bg-surface-elevated text-lg disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-teal";

function viewportPoint(
  viewport: HTMLElement,
  clientX: number,
  clientY: number,
): Point {
  const rect = viewport.getBoundingClientRect();
  return { x: clientX - rect.left, y: clientY - rect.top };
}

export function CardArtLightbox({
  open,
  src,
  cardType,
  cardName,
  onClose,
}: {
  open: boolean;
  src: string;
  cardType?: string | null;
  cardName: string;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const pointersRef = useRef<Map<number, GesturePointer>>(new Map());
  const pinchStartRef = useRef<{
    zoom: number;
    pan: Pan;
    distance: number;
    mid: Point;
  } | null>(null);
  const panStartRef = useRef<{ pan: Pan; point: Point } | null>(null);
  const tapRef = useRef<{ time: number; point: Point } | null>(null);
  const movedRef = useRef(false);
  const zoomRef = useRef(CARD_ART_ZOOM_MIN);
  const panRef = useRef<Pan>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(CARD_ART_ZOOM_MIN);
  const [pan, setPan] = useState<Pan>({ x: 0, y: 0 });
  const [viewportSize, setViewportSize] = useState<Size>({ width: 0, height: 0 });
  const [contentSize, setContentSize] = useState<Size>({ width: 0, height: 0 });

  const applyTransform = useCallback((nextZoom: number, nextPan: Pan) => {
    zoomRef.current = nextZoom;
    panRef.current = nextPan;
    setZoom(nextZoom);
    setPan(nextPan);
  }, []);

  const resetTransform = useCallback(() => {
    applyTransform(CARD_ART_ZOOM_MIN, { x: 0, y: 0 });
    pointersRef.current.clear();
    pinchStartRef.current = null;
    panStartRef.current = null;
    tapRef.current = null;
    movedRef.current = false;
  }, [applyTransform]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (open && !dialog.open) {
      resetTransform();
      dialog.showModal();
      dialog.focus({ preventScroll: true });
    }
    if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, resetTransform]);

  useEffect(() => {
    const viewport = viewportRef.current;
    const content = contentRef.current;
    if (!open || !viewport || !content) {
      return;
    }

    const measure = () => {
      setViewportSize({
        width: viewport.clientWidth,
        height: viewport.clientHeight,
      });
      setContentSize({
        width: content.offsetWidth,
        height: content.offsetHeight,
      });
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(content);
    return () => observer.disconnect();
  }, [open, src]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const nextPan = clampPan(panRef.current, contentSize, viewportSize, zoomRef.current);
    if (nextPan.x !== panRef.current.x || nextPan.y !== panRef.current.y) {
      applyTransform(zoomRef.current, nextPan);
    }
  }, [applyTransform, contentSize, open, viewportSize]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!open || !viewport) {
      return;
    }

    const preventBrowserGesture = (event: Event) => {
      event.preventDefault();
    };

    viewport.addEventListener("gesturestart", preventBrowserGesture);
    viewport.addEventListener("gesturechange", preventBrowserGesture);
    viewport.addEventListener("gestureend", preventBrowserGesture);
    return () => {
      viewport.removeEventListener("gesturestart", preventBrowserGesture);
      viewport.removeEventListener("gesturechange", preventBrowserGesture);
      viewport.removeEventListener("gestureend", preventBrowserGesture);
    };
  }, [open]);

  function currentSizes(): { viewport: Size; content: Size } {
    const viewport = viewportRef.current;
    const content = contentRef.current;
    return {
      viewport: {
        width: viewport?.clientWidth || viewportSize.width,
        height: viewport?.clientHeight || viewportSize.height,
      },
      content: {
        width: content?.offsetWidth || contentSize.width,
        height: content?.offsetHeight || contentSize.height,
      },
    };
  }

  function changeZoom(delta: number) {
    const { viewport, content } = currentSizes();
    const next = zoomAroundViewportPoint({
      currentZoom: zoomRef.current,
      nextZoom: stepZoom(zoomRef.current, delta),
      currentPan: panRef.current,
      viewportPoint: { x: viewport.width / 2, y: viewport.height / 2 },
      viewport,
      content,
    });
    applyTransform(next.zoom, next.pan);
  }

  function activePointers(): GesturePointer[] {
    return [...pointersRef.current.values()];
  }

  function beginPinch() {
    const points = activePointers();
    if (points.length < 2) {
      return;
    }
    panStartRef.current = null;
    pinchStartRef.current = {
      zoom: zoomRef.current,
      pan: panRef.current,
      distance: pointerDistance(points[0], points[1]),
      mid: pointerMidpoint(points[0], points[1]),
    };
  }

  function beginPan(point: Point) {
    pinchStartRef.current = null;
    panStartRef.current = { pan: panRef.current, point };
  }

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) {
      return;
    }
    const viewport = viewportRef.current;
    if (!viewport) {
      return;
    }
    event.preventDefault();
    viewport.setPointerCapture(event.pointerId);
    const point = viewportPoint(viewport, event.clientX, event.clientY);
    pointersRef.current.set(event.pointerId, { id: event.pointerId, ...point });
    movedRef.current = false;

    if (pointersRef.current.size >= 2) {
      beginPinch();
      return;
    }
    beginPan(point);
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const viewport = viewportRef.current;
    if (!viewport || !pointersRef.current.has(event.pointerId)) {
      return;
    }
    event.preventDefault();
    const point = viewportPoint(viewport, event.clientX, event.clientY);
    const previous = pointersRef.current.get(event.pointerId);
    pointersRef.current.set(event.pointerId, { id: event.pointerId, ...point });
    if (
      previous &&
      Math.hypot(point.x - previous.x, point.y - previous.y) > TAP_MOVE_SLOP_PX
    ) {
      movedRef.current = true;
    }

    const { viewport: viewportSizeNow, content } = currentSizes();
    const points = activePointers();

    if (points.length >= 2 && pinchStartRef.current) {
      const start = pinchStartRef.current;
      const next = pinchTransform({
        startZoom: start.zoom,
        startPan: start.pan,
        startDistance: start.distance,
        startMid: start.mid,
        currentDistance: pointerDistance(points[0], points[1]),
        currentMid: pointerMidpoint(points[0], points[1]),
        viewport: viewportSizeNow,
        content,
      });
      applyTransform(next.zoom, next.pan);
      return;
    }

    if (points.length === 1 && panStartRef.current && zoomRef.current > CARD_ART_ZOOM_MIN) {
      const start = panStartRef.current;
      applyTransform(
        zoomRef.current,
        panByDelta(
          start.pan,
          { x: point.x - start.point.x, y: point.y - start.point.y },
          content,
          viewportSizeNow,
          zoomRef.current,
        ),
      );
    }
  }

  function finishPointer(event: ReactPointerEvent<HTMLDivElement>) {
    const viewport = viewportRef.current;
    if (!pointersRef.current.has(event.pointerId)) {
      return;
    }
    pointersRef.current.delete(event.pointerId);
    if (viewport?.hasPointerCapture(event.pointerId)) {
      viewport.releasePointerCapture(event.pointerId);
    }

    const points = activePointers();
    if (points.length >= 2) {
      beginPinch();
      return;
    }
    if (points.length === 1) {
      beginPan(points[0]);
      return;
    }

    pinchStartRef.current = null;
    panStartRef.current = null;

    if (movedRef.current || !viewport) {
      tapRef.current = null;
      return;
    }

    const point = viewportPoint(viewport, event.clientX, event.clientY);
    const now = Date.now();
    const previousTap = tapRef.current;
    if (
      previousTap &&
      now - previousTap.time <= DOUBLE_TAP_MS &&
      Math.hypot(point.x - previousTap.point.x, point.y - previousTap.point.y) <=
        DOUBLE_TAP_SLOP_PX
    ) {
      const { viewport: viewportSizeNow, content } = currentSizes();
      const nextZoom =
        zoomRef.current > CARD_ART_ZOOM_MIN
          ? CARD_ART_ZOOM_MIN
          : CARD_ART_DOUBLE_TAP_ZOOM;
      const next = zoomAroundViewportPoint({
        currentZoom: zoomRef.current,
        nextZoom,
        currentPan: panRef.current,
        viewportPoint: point,
        viewport: viewportSizeNow,
        content,
      });
      applyTransform(next.zoom, next.pan);
      tapRef.current = null;
      return;
    }

    tapRef.current = { time: now, point };
  }

  return (
    <dialog
      ref={dialogRef}
      tabIndex={-1}
      aria-label={`Arte de ${cardName}`}
      className="card-art-lightbox-dialog w-[min(100%,42rem)] rounded-2xl border-0 bg-surface p-0 text-foreground shadow-lg backdrop:bg-brand-dark-teal/60"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) {
          onClose();
        }
      }}
    >
      <div className="flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 truncate text-sm font-semibold">{cardName}</p>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              className={controlButtonClass}
              aria-label="Menos zoom"
              disabled={zoom <= CARD_ART_ZOOM_MIN}
              onClick={() => changeZoom(-CARD_ART_ZOOM_STEP)}
            >
              <Minus size={18} aria-hidden />
            </button>
            <span className="w-14 text-center text-xs tabular-nums text-muted">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              className={controlButtonClass}
              aria-label="Mais zoom"
              disabled={zoom >= CARD_ART_ZOOM_MAX}
              onClick={() => changeZoom(CARD_ART_ZOOM_STEP)}
            >
              <Plus size={18} aria-hidden />
            </button>
            <button
              type="button"
              className={controlButtonClass}
              aria-label="Fechar arte"
              onClick={onClose}
            >
              <X size={18} aria-hidden />
            </button>
          </div>
        </div>
        <div
          ref={viewportRef}
          className="card-art-lightbox-viewport relative h-[min(78dvh,40rem)] overflow-hidden overscroll-contain rounded-xl bg-surface-elevated/50"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={finishPointer}
          onPointerCancel={finishPointer}
        >
          <div
            className="flex h-full w-full items-center justify-center"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: "center center",
            }}
          >
            <div ref={contentRef} className="w-fit">
              <CardArtImage
                src={src}
                alt={cardName}
                cardType={cardType}
                width={320}
                height={448}
                sizes="90vw"
                className="h-[min(72dvh,28rem)] w-[min(90vw,20rem)] rounded-lg shadow-md"
              />
            </div>
          </div>
        </div>
        <p className="text-center text-xs text-muted">
          Pinça para aproximar ou usa os botões. Com zoom, arrasta para ver os
          cantos. Toca duas vezes para alternar o zoom.
        </p>
      </div>
    </dialog>
  );
}
