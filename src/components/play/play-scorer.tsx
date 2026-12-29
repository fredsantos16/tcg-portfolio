"use client";

import { Maximize2, Minimize2 } from "lucide-react";
import { useEffect, useState } from "react";
import { PlayNamePicker } from "@/components/play/play-name-picker";
import { snapshotPlayClock } from "@/lib/play/clock";
import {
  currentGame,
  declareDraw,
  gamesWon,
  lastGameLoser,
  scoreGame,
  scorePoint,
  startNextGame,
  undoLastPoint,
} from "@/lib/play/match";
import { methodLabel, resultLabel, sideLabel } from "@/lib/play/stats";
import type {
  PlayCatalog,
  PlayMatchState,
  PlayPointMethod,
  PlaySide,
} from "@/lib/play/types";

const METHODS: PlayPointMethod[] = ["hold", "conquer", "ability"];

function PointButtons({
  side,
  disabled,
  onScore,
}: {
  side: PlaySide;
  disabled: boolean;
  onScore: (side: PlaySide, method: PlayPointMethod) => void;
}) {
  const buttonClass =
    side === "opponent" ? "play-score-btn play-score-btn-opponent" : "play-score-btn play-score-btn-self";
  return (
    <div className="grid grid-cols-3 gap-2">
      {METHODS.map((method) => (
        <button
          key={method}
          type="button"
          className={buttonClass}
          disabled={disabled}
          onClick={() => onScore(side, method)}
        >
          {methodLabel(method)}
        </button>
      ))}
    </div>
  );
}

function SidePanel({
  side,
  legend,
  score,
  disabled,
  onScore,
}: {
  side: PlaySide;
  legend: string;
  score: number;
  disabled: boolean;
  onScore: (side: PlaySide, method: PlayPointMethod) => void;
}) {
  const opponent = side === "opponent";
  return (
    <section
      className={`play-side ${opponent ? "play-side-opponent" : "play-side-self"}`}
    >
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="play-side-kicker">{opponent ? "Adversário" : "Tu"}</p>
          <p className="font-display truncate">{legend}</p>
        </div>
        <p className="play-score tabular-nums" aria-label={`${opponent ? "Adversário" : "Tu"}: ${score} pontos`}>
          {score}
        </p>
      </div>
      <PointButtons side={side} disabled={disabled} onScore={onScore} />
    </section>
  );
}

function SharedPointOrder({
  points,
}: {
  points: PlayMatchState["games"][number]["points"];
}) {
  if (points.length === 0) {
    return null;
  }
  return (
    <section className="space-y-2">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">
        Ordem dos pontos
      </h2>
      <ol className="flex max-h-28 flex-wrap gap-1 overflow-auto text-xs">
        {points.map((point) => (
          <li
            key={point.seq}
            className={`rounded-full px-2 py-1 ${
              point.side === "opponent"
                ? "bg-brand-dark-teal text-brand-off-white"
                : "bg-brand-aquamarine text-brand-dark-teal"
            }`}
          >
            {point.seq}. {sideLabel(point.side)} · {methodLabel(point.method)}
          </li>
        ))}
      </ol>
    </section>
  );
}

function BetweenGamesPanel({
  match,
  catalog,
  onChange,
}: {
  match: PlayMatchState;
  catalog: PlayCatalog;
  onChange: (next: PlayMatchState) => void;
}) {
  const game = currentGame(match);
  const loser = lastGameLoser(match);
  const [step, setStep] = useState<1 | 2>(1);
  const [nextFirst, setNextFirst] = useState<PlaySide | null>(null);
  const [nextSelfBf, setNextSelfBf] = useState<string[]>([]);
  const [nextOppBf, setNextOppBf] = useState<string[]>([]);
  const [betweenError, setBetweenError] = useState<string | null>(null);

  function confirmNextGame() {
    if (!nextFirst) {
      setBetweenError("O perdedor escolhe quem começa o próximo jogo.");
      setStep(1);
      return;
    }
    if (nextSelfBf.length === 0 || nextOppBf.length === 0) {
      setBetweenError("Os dois jogadores escolhem battlefields outra vez.");
      return;
    }
    onChange(
      startNextGame(match, {
        firstPlayer: nextFirst,
        selfBattlefields: nextSelfBf,
        opponentBattlefields: nextOppBf,
      }),
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-auto p-4">
      <h2 className="font-display">Próximo jogo</h2>
      <p className="mt-1 text-sm text-muted">
        {loser === "self" ? "Perdeste este jogo." : "O adversário perdeu este jogo."}{" "}
        Jogos {gamesWon(match).self}–{gamesWon(match).opponent}. O perdedor
        escolhe quem começa. Depois os dois escolhem battlefields.
      </p>
      <p className="mt-3 text-sm text-muted">Passo {step} de 2</p>

      {step === 1 ? (
        <fieldset className="mt-4 space-y-2">
          <legend className="field-label">Quem começa o jogo {game.index + 1}</legend>
          <div className="flex flex-wrap gap-2">
            {(["self", "opponent"] as const).map((side) => (
              <button
                key={side}
                type="button"
                aria-pressed={nextFirst === side}
                className={`nav-pill min-h-11 px-4 ${
                  nextFirst === side ? "nav-pill-active" : ""
                }`}
                onClick={() => {
                  setNextFirst(side);
                  setBetweenError(null);
                }}
              >
                Começa {sideLabel(side)}
              </button>
            ))}
          </div>
        </fieldset>
      ) : (
        <div className="mt-4 space-y-4">
          <PlayNamePicker
            label="Os teus battlefields"
            options={catalog.battlefields}
            value={nextSelfBf}
            onChange={setNextSelfBf}
            multiple
            maxSelected={3}
          />
          <PlayNamePicker
            label="Battlefields do adversário"
            options={catalog.battlefields}
            value={nextOppBf}
            onChange={setNextOppBf}
            multiple
            maxSelected={3}
          />
        </div>
      )}

      {betweenError ? (
        <p className="mt-3 text-sm text-danger">{betweenError}</p>
      ) : null}

      <div className="mt-5 flex flex-wrap gap-2">
        {step === 2 ? (
          <button
            type="button"
            className="btn-ghost min-h-11"
            onClick={() => {
              setBetweenError(null);
              setStep(1);
            }}
          >
            Voltar
          </button>
        ) : null}
        {step === 1 ? (
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              if (!nextFirst) {
                setBetweenError("O perdedor escolhe quem começa o próximo jogo.");
                return;
              }
              setBetweenError(null);
              setStep(2);
            }}
          >
            Continuar
          </button>
        ) : (
          <button type="button" className="btn-primary" onClick={confirmNextGame}>
            Começar jogo {game.index + 1}
          </button>
        )}
      </div>
    </div>
  );
}

export function PlayScorer({
  match,
  catalog,
  saveError,
  saving,
  onChange,
  onExit,
}: {
  match: PlayMatchState;
  catalog: PlayCatalog;
  saveError: string | null;
  saving: boolean;
  onChange: (next: PlayMatchState) => void;
  onExit: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    document.body.dataset.playMatch = "1";
    return () => {
      delete document.body.dataset.playMatch;
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    function onFs() {
      setFullscreen(Boolean(document.fullscreenElement));
    }
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const clock = snapshotPlayClock(match.startedAt, match.timeLimitSeconds, now);
  const game = currentGame(match);
  const scores = scoreGame(game);
  const wins = gamesWon(match);
  const scoringLocked = match.phase !== "playing";

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      setFullscreen((value) => !value);
    }
  }

  function confirmLeave() {
    if (match.phase === "finished") {
      onExit();
      return;
    }
    if (
      window.confirm(
        "Sair da partida? O progresso fica neste dispositivo até acabares ou anulares.",
      )
    ) {
      onExit();
    }
  }

  return (
    <div className="fixed inset-0 z-[80] flex flex-col bg-background text-foreground">
      <header className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">
            {match.selfLegend} vs {match.opponentLegend}
          </p>
          <p className="text-xs text-muted">
            {match.format === "bo3" ? "Best of 3" : "Best of 1"} · jogos {wins.self}–
            {wins.opponent}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="btn-ghost min-h-11 px-3 font-semibold text-foreground"
            onClick={() => onChange(undoLastPoint(match))}
          >
            Anular
          </button>
          <button
            type="button"
            className="btn-ghost min-h-11 px-3"
            onClick={() => void toggleFullscreen()}
            aria-label={fullscreen ? "Sair de ecrã inteiro" : "Ecrã inteiro"}
          >
            {fullscreen ? (
              <Minimize2 size={18} aria-hidden />
            ) : (
              <Maximize2 size={18} aria-hidden />
            )}
          </button>
        </div>
      </header>

      <div className="flex items-center justify-center gap-3 border-b border-border px-3 py-2">
        <p
          className={`font-hero text-3xl tabular-nums ${
            clock.expired ? "play-clock-overtime" : ""
          }`}
          aria-live="polite"
        >
          {clock.label}
        </p>
        {clock.expired ? (
          <p className="text-sm font-semibold text-brand-amber">Tempo esgotado</p>
        ) : (
          <p className="text-sm text-muted">
            Jogo {game.index}
            {game.firstPlayer ? ` · começa ${sideLabel(game.firstPlayer)}` : ""}
          </p>
        )}
      </div>

      {match.phase === "between_games" ? (
        <BetweenGamesPanel match={match} catalog={catalog} onChange={onChange} />
      ) : (
        <section className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-3">
          <SidePanel
            side="opponent"
            legend={match.opponentLegend}
            score={scores.opponent}
            disabled={scoringLocked}
            onScore={(side, method) => onChange(scorePoint(match, side, method))}
          />

          <SharedPointOrder points={game.points} />

          <p className="text-center text-xs text-muted">
            {game.selfBattlefields.join(" · ")} vs {game.opponentBattlefields.join(" · ")}
          </p>

          <SidePanel
            side="self"
            legend={match.selfLegend}
            score={scores.self}
            disabled={scoringLocked}
            onScore={(side, method) => onChange(scorePoint(match, side, method))}
          />
        </section>
      )}

      {match.phase === "finished" ? (
        <div className="border-t border-border bg-surface p-4">
          <p className="font-display">
            {match.result ? resultLabel(match.result) : "Partida terminada"}
          </p>
          <p className="mt-1 text-sm text-muted">
            Jogos {wins.self}–{wins.opponent}. A partida fica no histórico deste
            separador.
          </p>
          {saveError ? <p className="mt-2 text-sm text-danger">{saveError}</p> : null}
          <button
            type="button"
            className="btn-primary mt-3"
            onClick={onExit}
            disabled={saving}
          >
            {saving ? "A guardar…" : saveError ? "Tentar guardar outra vez" : "Voltar ao Play"}
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-3 py-2">
          <button
            type="button"
            className="btn-ghost min-h-11"
            onClick={confirmLeave}
          >
            Sair
          </button>
          {clock.expired && match.phase === "playing" ? (
            <button
              type="button"
              className="btn-primary"
              onClick={() => onChange(declareDraw(match, Date.now(), true))}
            >
              Declarar empate
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}
