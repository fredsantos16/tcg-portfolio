"use client";

import {
  Maximize2,
  Minimize2,
  Undo2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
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
  return (
    <div className="grid grid-cols-3 gap-2">
      {METHODS.map((method) => (
        <button
          key={method}
          type="button"
          className="btn-mint min-h-12 px-2"
          disabled={disabled}
          onClick={() => onScore(side, method)}
        >
          {methodLabel(method)}
        </button>
      ))}
    </div>
  );
}

function PointLog({
  points,
}: {
  points: PlayMatchState["games"][number]["points"];
}) {
  if (points.length === 0) {
    return <p className="text-xs text-muted">Ainda sem pontos.</p>;
  }
  return (
    <ol className="flex max-h-24 flex-wrap gap-1 overflow-auto text-xs">
      {points.map((point) => (
        <li
          key={point.seq}
          className="rounded-full bg-surface-elevated px-2 py-1"
        >
          {point.seq}. {sideLabel(point.side)} · {methodLabel(point.method)}
        </li>
      ))}
    </ol>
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
  const [nextFirst, setNextFirst] = useState<PlaySide | null>(null);
  const [nextSelfBf, setNextSelfBf] = useState<string[]>([]);
  const [nextOppBf, setNextOppBf] = useState<string[]>([]);
  const [betweenError, setBetweenError] = useState<string | null>(null);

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
  const loser = lastGameLoser(match);

  const selfLog = useMemo(
    () => game.points.filter((point) => point.side === "self"),
    [game.points],
  );
  const opponentLog = useMemo(
    () => game.points.filter((point) => point.side === "opponent"),
    [game.points],
  );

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

  function apply(next: PlayMatchState) {
    onChange(next);
  }

  function confirmNextGame() {
    if (!nextFirst) {
      setBetweenError("O perdedor escolhe quem começa o próximo jogo.");
      return;
    }
    if (nextSelfBf.length === 0 || nextOppBf.length === 0) {
      setBetweenError("Os dois jogadores escolhem battlefields outra vez.");
      return;
    }
    apply(
      startNextGame(match, {
        firstPlayer: nextFirst,
        selfBattlefields: nextSelfBf,
        opponentBattlefields: nextOppBf,
      }),
    );
    setNextFirst(null);
    setNextSelfBf([]);
    setNextOppBf([]);
    setBetweenError(null);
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
            {game.firstPlayer
              ? ` · começa ${sideLabel(game.firstPlayer)}`
              : ""}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="btn-ghost min-h-11 px-3"
            onClick={() => apply(undoLastPoint(match))}
            aria-label="Anular o último ponto"
          >
            <Undo2 size={18} aria-hidden />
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
          <p className="text-sm text-muted">Jogo {game.index}</p>
        )}
      </div>

      <section className="flex min-h-0 flex-1 flex-col justify-between gap-3 overflow-auto p-3">
        <div className="card space-y-2">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-xs text-muted">Adversário</p>
              <p className="font-display">{match.opponentLegend}</p>
            </div>
            <p className="font-hero text-5xl tabular-nums">{scores.opponent}</p>
          </div>
          <PointButtons
            side="opponent"
            disabled={scoringLocked}
            onScore={(side, method) => apply(scorePoint(match, side, method))}
          />
          <PointLog points={opponentLog} />
        </div>

        <div className="text-center text-xs text-muted">
          {game.selfBattlefields.join(" · ")} vs {game.opponentBattlefields.join(" · ")}
        </div>

        <div className="card space-y-2">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-xs text-muted">Tu</p>
              <p className="font-display">{match.selfLegend}</p>
            </div>
            <p className="font-hero text-5xl tabular-nums">{scores.self}</p>
          </div>
          <PointButtons
            side="self"
            disabled={scoringLocked}
            onScore={(side, method) => apply(scorePoint(match, side, method))}
          />
          <PointLog points={selfLog} />
        </div>
      </section>

      {match.phase === "between_games" ? (
        <div className="max-h-[70dvh] overflow-auto border-t border-border bg-surface p-4">
          <h2 className="font-display">Próximo jogo</h2>
          <p className="mt-1 text-sm text-muted">
            {loser === "self" ? "Perdeste este jogo." : "O adversário perdeu este jogo."}{" "}
            O perdedor escolhe quem começa. Depois os dois escolhem battlefields.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {(["self", "opponent"] as const).map((side) => (
              <button
                key={side}
                type="button"
                aria-pressed={nextFirst === side}
                className={`nav-pill min-h-11 px-4 ${
                  nextFirst === side ? "nav-pill-active" : ""
                }`}
                onClick={() => setNextFirst(side)}
              >
                Começa {sideLabel(side)}
              </button>
            ))}
          </div>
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
          {betweenError ? (
            <p className="mt-2 text-sm text-danger">{betweenError}</p>
          ) : null}
          <button
            type="button"
            className="btn-primary mt-4"
            onClick={confirmNextGame}
          >
            Começar jogo {game.index + 1}
          </button>
        </div>
      ) : null}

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
            onClick={() => {
              if (
                window.confirm(
                  "Sair da partida? O progresso fica neste dispositivo até acabares ou anulares.",
                )
              ) {
                onExit();
              }
            }}
          >
            Sair
          </button>
          {clock.expired ? (
            <button
              type="button"
              className="btn-primary"
              onClick={() => apply(declareDraw(match, Date.now(), true))}
            >
              Declarar empate
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}
