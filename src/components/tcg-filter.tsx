"use client";

import { GAME_LABELS, GAME_SLUGS, type GameFilter } from "@/lib/games";

export function TcgFilter({
  value,
  onChange,
  label,
}: {
  value: GameFilter;
  onChange: (next: GameFilter) => void;
  label: string;
}) {
  return (
    <div
      className="inline-flex max-w-full flex-wrap gap-1 rounded-full bg-surface-elevated p-1"
      role="group"
      aria-label={label}
    >
      <button
        type="button"
        aria-pressed={value === "all"}
        onClick={() => onChange("all")}
        className={`nav-pill min-h-11 px-4 ${
          value === "all" ? "nav-pill-active" : "bg-transparent"
        }`}
      >
        Todos
      </button>
      {GAME_SLUGS.map((game) => (
        <button
          key={game}
          type="button"
          aria-pressed={value === game}
          onClick={() => onChange(game)}
          className={`nav-pill min-h-11 px-4 ${
            value === game ? "nav-pill-active" : "bg-transparent"
          }`}
        >
          {GAME_LABELS[game]}
        </button>
      ))}
    </div>
  );
}
