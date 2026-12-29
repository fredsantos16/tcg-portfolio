"use client";

import { useState } from "react";
import { PlayNamePicker } from "@/components/play/play-name-picker";
import {
  DEFAULT_TIME_LIMIT_SECONDS,
  MAX_TIME_LIMIT_SECONDS,
  MIN_TIME_LIMIT_SECONDS,
} from "@/lib/play/types";
import type {
  PlayCatalog,
  PlayFormat,
  PlayMatchSetup,
  PlaySide,
} from "@/lib/play/types";

const STEPS = [
  { id: 1, label: "Formato" },
  { id: 2, label: "Legends" },
  { id: 3, label: "Battlefields" },
  { id: 4, label: "Começar" },
] as const;

type SetupStep = (typeof STEPS)[number]["id"];

export function PlaySetup({
  catalog,
  onCancel,
  onStart,
}: {
  catalog: PlayCatalog;
  onCancel: () => void;
  onStart: (setup: PlayMatchSetup) => void;
}) {
  const [step, setStep] = useState<SetupStep>(1);
  const [format, setFormat] = useState<PlayFormat>("bo1");
  const [minutes, setMinutes] = useState(DEFAULT_TIME_LIMIT_SECONDS / 60);
  const [selfLegend, setSelfLegend] = useState<string[]>([]);
  const [opponentLegend, setOpponentLegend] = useState<string[]>([]);
  const [selfBattlefields, setSelfBattlefields] = useState<string[]>([]);
  const [opponentBattlefields, setOpponentBattlefields] = useState<string[]>([]);
  const [firstPlayer, setFirstPlayer] = useState<PlaySide | "unset">("unset");
  const [error, setError] = useState<string | null>(null);

  function validateStep(current: SetupStep): string | null {
    if (current === 1) {
      const timeLimitSeconds = Math.round(minutes) * 60;
      if (
        !Number.isFinite(minutes) ||
        timeLimitSeconds < MIN_TIME_LIMIT_SECONDS ||
        timeLimitSeconds > MAX_TIME_LIMIT_SECONDS
      ) {
        return "O tempo por ronda vai de 5 minutos a 3 horas.";
      }
      return null;
    }
    if (current === 2) {
      if (!selfLegend[0] || !opponentLegend[0]) {
        return "Escolhe a tua legend e a do adversário.";
      }
      return null;
    }
    if (current === 3) {
      if (selfBattlefields.length === 0 || opponentBattlefields.length === 0) {
        return "Cada jogador precisa de pelo menos um battlefield.";
      }
      return null;
    }
    return null;
  }

  function goNext() {
    const message = validateStep(step);
    if (message) {
      setError(message);
      return;
    }
    setError(null);
    if (step < 4) {
      setStep((step + 1) as SetupStep);
    }
  }

  function goBack() {
    setError(null);
    if (step === 1) {
      onCancel();
      return;
    }
    setStep((step - 1) as SetupStep);
  }

  function submit() {
    for (const current of [1, 2, 3] as const) {
      const message = validateStep(current);
      if (message) {
        setError(message);
        setStep(current);
        return;
      }
    }
    const timeLimitSeconds = Math.round(minutes) * 60;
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

      <div className="space-y-1">
        <p className="text-sm text-muted">
          Passo {step} de {STEPS.length}
        </p>
        <ol className="play-setup-steps" aria-label="Passos da configuração">
          {STEPS.map((entry) => {
            const active = entry.id === step;
            const done = entry.id < step;
            return (
              <li
                key={entry.id}
                className={
                  active
                    ? "play-setup-step play-setup-step-active"
                    : done
                      ? "play-setup-step play-setup-step-done"
                      : "play-setup-step"
                }
                aria-current={active ? "step" : undefined}
              >
                {entry.id}. {entry.label}
              </li>
            );
          })}
        </ol>
      </div>

      {step === 1 ? (
        <div className="space-y-5">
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
                  className={`play-choice ${
                    format === value ? "play-choice-active" : ""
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
        </div>
      ) : null}

      {step === 2 ? (
        <div className="space-y-5">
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
        </div>
      ) : null}

      {step === 3 ? (
        <div className="space-y-5">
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
        </div>
      ) : null}

      {step === 4 ? (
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
                className={`play-choice ${
                  firstPlayer === value ? "play-choice-active" : ""
                }`}
                onClick={() => setFirstPlayer(value)}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>
      ) : null}

      {error ? <p className="text-sm text-danger">{error}</p> : null}

      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-ghost min-h-11" onClick={goBack}>
          Voltar
        </button>
        {step < 4 ? (
          <button type="button" className="btn-primary" onClick={goNext}>
            Continuar
          </button>
        ) : (
          <button type="button" className="btn-primary" onClick={submit}>
            Começar
          </button>
        )}
      </div>
    </div>
  );
}
