"use client";

import { useState } from "react";
import { PlayNamePicker } from "@/components/play/play-name-picker";
import { DEFAULT_TIME_LIMIT_SECONDS } from "@/lib/play/types";
import type {
  PlayCatalog,
  PlayFormat,
  PlayMatchSetup,
  PlaySide,
} from "@/lib/play/types";

export function PlaySetup({
  catalog,
  onCancel,
  onStart,
}: {
  catalog: PlayCatalog;
  onCancel: () => void;
  onStart: (setup: PlayMatchSetup) => void;
}) {
  const [format, setFormat] = useState<PlayFormat>("bo1");
  const [minutes, setMinutes] = useState(DEFAULT_TIME_LIMIT_SECONDS / 60);
  const [selfLegend, setSelfLegend] = useState<string[]>([]);
  const [opponentLegend, setOpponentLegend] = useState<string[]>([]);
  const [selfBattlefields, setSelfBattlefields] = useState<string[]>([]);
  const [opponentBattlefields, setOpponentBattlefields] = useState<string[]>([]);
  const [firstPlayer, setFirstPlayer] = useState<PlaySide | "unset">("unset");
  const [error, setError] = useState<string | null>(null);

  function submit() {
    if (!selfLegend[0] || !opponentLegend[0]) {
      setError("Escolhe a tua legend e a do adversário.");
      return;
    }
    if (selfBattlefields.length === 0 || opponentBattlefields.length === 0) {
      setError("Cada jogador precisa de pelo menos um battlefield.");
      return;
    }
    const timeLimitSeconds = Math.round(minutes) * 60;
    if (timeLimitSeconds < 5 * 60 || timeLimitSeconds > 3 * 60 * 60) {
      setError("O tempo por ronda vai de 5 minutos a 3 horas.");
      return;
    }
    onStart({
      game: "riftbound",
      format,
      timeLimitSeconds,
      selfLegend: selfLegend[0],
      opponentLegend: opponentLegend[0],
      selfBattlefields,
      opponentBattlefields,
      firstPlayer: firstPlayer === "unset" ? null : firstPlayer,
    });
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display">Nova partida Riftbound</h2>
        <p className="mt-1 text-sm text-muted">
          Os dois jogadores marcam no mesmo telemóvel. Um jogo acaba aos 8
          pontos.
        </p>
      </div>

      <fieldset className="space-y-2">
        <legend className="field-label">Formato</legend>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["bo1", "Best of 1"],
              ["bo3", "Best of 3"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={format === value}
              className={`nav-pill min-h-11 px-4 ${
                format === value ? "nav-pill-active" : ""
              }`}
              onClick={() => setFormat(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </fieldset>

      <label className="block space-y-2">
        <span className="field-label">Tempo por ronda (minutos)</span>
        <input
          className="input-field w-full max-w-xs"
          type="number"
          min={5}
          max={180}
          value={minutes}
          onChange={(event) => setMinutes(Number(event.target.value))}
        />
      </label>

      <PlayNamePicker
        label="A tua legend"
        options={catalog.legends}
        value={selfLegend}
        onChange={setSelfLegend}
      />
      <PlayNamePicker
        label="Legend do adversário"
        options={catalog.legends}
        value={opponentLegend}
        onChange={setOpponentLegend}
      />
      <PlayNamePicker
        label="Os teus battlefields"
        options={catalog.battlefields}
        value={selfBattlefields}
        onChange={setSelfBattlefields}
        multiple
        maxSelected={3}
      />
      <PlayNamePicker
        label="Battlefields do adversário"
        options={catalog.battlefields}
        value={opponentBattlefields}
        onChange={setOpponentBattlefields}
        multiple
        maxSelected={3}
      />

      <fieldset className="space-y-2">
        <legend className="field-label">Quem começa (opcional)</legend>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["unset", "Não definir"],
              ["self", "Tu"],
              ["opponent", "Adversário"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={firstPlayer === value}
              className={`nav-pill min-h-11 px-4 ${
                firstPlayer === value ? "nav-pill-active" : ""
              }`}
              onClick={() => setFirstPlayer(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </fieldset>

      {error ? <p className="text-sm text-danger">{error}</p> : null}

      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary" onClick={submit}>
          Começar
        </button>
        <button type="button" className="btn-ghost min-h-11" onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </div>
  );
}
