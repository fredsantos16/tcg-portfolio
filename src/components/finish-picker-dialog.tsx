"use client";

import { useEffect, useId, useRef } from "react";
import type { CardFinishOption } from "@/lib/printings/available-finishes";

const FINISH_LABELS: Record<CardFinishOption, string> = {
  normal: "Normal",
  foil: "Foil",
};

export function FinishPickerDialog({
  open,
  title,
  finishes,
  quantities,
  onPick,
  onClose,
}: {
  open: boolean;
  title: string;
  finishes: CardFinishOption[];
  quantities?: Partial<Record<CardFinishOption, number>>;
  onPick: (finish: CardFinishOption) => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (open && !dialog.open) {
      dialog.showModal();
    }
    if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="finish-picker-dialog w-[min(100%,24rem)] rounded-2xl border-0 bg-surface p-0 text-foreground shadow-lg backdrop:bg-brand-dark-teal/45"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) {
          onClose();
        }
      }}
    >
      <div className="space-y-4 p-5">
        <h2 id={titleId} className="font-display text-brand-teal">
          {title}
        </h2>
        <div className="grid gap-2">
          {finishes.map((finish) => {
            const quantity = quantities?.[finish];
            return (
              <button
                key={finish}
                type="button"
                className="flex min-h-12 items-center justify-between rounded-xl border border-border bg-surface-elevated/70 px-4 text-left font-semibold hover:border-brand-teal/40"
                onClick={() => onPick(finish)}
              >
                <span>{FINISH_LABELS[finish]}</span>
                {quantity != null ? (
                  <span className="text-sm font-medium text-muted">
                    {quantity} {quantity === 1 ? "cópia" : "cópias"}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        <button type="button" className="btn-ghost w-full" onClick={onClose}>
          Cancelar
        </button>
      </div>
    </dialog>
  );
}
