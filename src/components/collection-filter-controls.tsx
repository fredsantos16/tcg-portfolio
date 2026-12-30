"use client";

import { ListFilter, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  COLLECTION_TYPE_FILTER_LABELS,
  COLLECTION_TYPE_FILTERS,
  collectionActiveFilterChips,
  type CollectionSetFilterValue,
  type CollectionSetOption,
  type CollectionTypeFilterValue,
} from "@/lib/collection-filters";

export function CollectionFilterControls({
  setFilter,
  typeFilter,
  setOptions,
  onSetFilterChange,
  onTypeFilterChange,
  children,
}: {
  setFilter: CollectionSetFilterValue;
  typeFilter: CollectionTypeFilterValue;
  setOptions: readonly CollectionSetOption[];
  onSetFilterChange: (next: CollectionSetFilterValue) => void;
  onTypeFilterChange: (next: CollectionTypeFilterValue) => void;
  children: ReactNode;
}) {
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const chips = collectionActiveFilterChips({ setFilter, typeFilter, setOptions });

  function closePanel(restoreFocus: boolean) {
    setOpen(false);
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  }

  useEffect(() => {
    if (!open) {
      return;
    }
    function onPointerDown(event: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        closePanel(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closePanel(true);
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="space-y-2">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">{children}</div>
        <button
          ref={triggerRef}
          type="button"
          className={`nav-pill min-h-13 shrink-0 border border-border bg-surface px-4 ${
            chips.length > 0 || open ? "nav-pill-active" : ""
          }`}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((current) => !current)}
        >
          <ListFilter size={18} aria-hidden />
          Filtros
        </button>
      </div>
      {chips.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          {chips.map((chip) => (
            <button
              key={chip.kind}
              type="button"
              className="nav-pill nav-pill-active min-h-9 max-w-full px-3 text-xs"
              aria-label={`Remover filtro ${chip.label}`}
              onClick={() => {
                if (chip.kind === "set") {
                  onSetFilterChange("all");
                  return;
                }
                onTypeFilterChange("all");
              }}
            >
              <span className="truncate">{chip.label}</span>
              <X size={14} aria-hidden />
            </button>
          ))}
        </div>
      ) : null}
      {open ? (
        <div
          id={panelId}
          className="grid gap-3 rounded-2xl border border-border bg-surface p-3 sm:grid-cols-2"
        >
          <label className="block min-w-0 space-y-1">
            <span className="field-label">Edição</span>
            <select
              className="input-field w-full"
              value={setFilter}
              aria-label="Filtrar coleção por edição"
              onChange={(event) =>
                onSetFilterChange(
                  event.target.value === "all" ? "all" : event.target.value,
                )
              }
            >
              <option value="all">Todas as edições</option>
              {setOptions.map((option) => (
                <option key={option.setCode} value={option.setCode}>
                  {option.setCode} · {option.setName}
                </option>
              ))}
            </select>
          </label>
          <label className="block min-w-0 space-y-1">
            <span className="field-label">Tipo</span>
            <select
              className="input-field w-full"
              value={typeFilter}
              aria-label="Filtrar coleção por tipo"
              onChange={(event) =>
                onTypeFilterChange(
                  event.target.value === "all"
                    ? "all"
                    : (event.target.value as CollectionTypeFilterValue),
                )
              }
            >
              <option value="all">Todos os tipos</option>
              {COLLECTION_TYPE_FILTERS.map((option) => (
                <option key={option} value={option}>
                  {COLLECTION_TYPE_FILTER_LABELS[option]}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : null}
    </div>
  );
}
