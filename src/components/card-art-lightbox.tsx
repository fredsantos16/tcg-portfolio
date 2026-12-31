"use client";

import { Minus, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CardArtImage } from "@/components/card-art-image";

const ZOOM_MIN = 1;
const ZOOM_MAX = 3;
const ZOOM_STEP = 0.25;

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
  const [zoom, setZoom] = useState(ZOOM_MIN);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (open && !dialog.open) {
      setZoom(ZOOM_MIN);
      dialog.showModal();
    }
    if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  function changeZoom(delta: number) {
    setZoom((current) => {
      const next = Math.round((current + delta) * 100) / 100;
      return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, next));
    });
  }

  return (
    <dialog
      ref={dialogRef}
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
              className="flex size-10 items-center justify-center rounded-full border border-border bg-surface-elevated text-lg disabled:opacity-40"
              aria-label="Menos zoom"
              disabled={zoom <= ZOOM_MIN}
              onClick={() => changeZoom(-ZOOM_STEP)}
            >
              <Minus size={18} aria-hidden />
            </button>
            <span className="w-14 text-center text-xs tabular-nums text-muted">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              className="flex size-10 items-center justify-center rounded-full border border-border bg-surface-elevated text-lg disabled:opacity-40"
              aria-label="Mais zoom"
              disabled={zoom >= ZOOM_MAX}
              onClick={() => changeZoom(ZOOM_STEP)}
            >
              <Plus size={18} aria-hidden />
            </button>
            <button
              type="button"
              className="flex size-10 items-center justify-center rounded-full border border-border bg-surface-elevated"
              aria-label="Fechar arte"
              onClick={onClose}
            >
              <X size={18} aria-hidden />
            </button>
          </div>
        </div>
        <div className="card-art-lightbox-viewport max-h-[min(78dvh,40rem)] overflow-auto overscroll-contain rounded-xl bg-surface-elevated/50 p-3 touch-pan-x touch-pan-y">
          <div
            className="mx-auto w-fit origin-top transition-transform duration-150"
            style={{ transform: `scale(${zoom})` }}
          >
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
        <p className="text-center text-xs text-muted">
          Pinça para aproximar ou usa os botões. Desliza para ver os cantos com zoom.
        </p>
      </div>
    </dialog>
  );
}