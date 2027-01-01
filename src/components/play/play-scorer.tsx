"use client";

import { Maximize2, Minimize2 } from "lucide-react";
import { useEffect, useState } from "react";
import { PlayHomeScreenHintDialog } from "@/components/play/play-home-screen-hint";
import { PlayMatchMenu } from "@/components/play/play-match-menu";
import { PlayNamePicker } from "@/components/play/play-name-picker";
import {
  canRequestPageFullscreen,
  exitPageFullscreen,
  pageFullscreenElement,
  requestPageFullscreen,
} from "@/lib/page-fullscreen";
import { snapshotPlayClock } from "@/lib/play/clock";
import { hasPlayTimer } from "@/lib/play/time-limit";
import {
  acceptAgreedDraw,
  canUndoMatch,
  canUndoSide,
  concedeGame,
  currentGame,
  declineAgreedDraw,
  endGameAfterTime,
  gamesWon,
  lastGameLoser,
  requestAgreedDraw,
  resolveConquerFinalPoint,
  scoreGame,
  scorePoint,
  startNextGame,
  undoLastPoint,
  undoSideAction,
} from "@/lib/play/match";
import { methodLabel, methodMark, resultLabel, sideLabel } from "@/lib/play/stats";
import type {
  PlayCatalog,
  PlayMatchState,
  PlayPointMethod,
  PlaySide,
} from "@/lib/play/types";

const METHODS: PlayPointMethod[] = ["hold", "conquer", "ability"];

function sideKicker(side: PlaySide, firstPlayer: PlaySide | null): string {
  if (!firstPlayer) {
    return side === "opponent" ? "Adversário" : "Tu";
  }
  return firstPlayer === side ? "1st" : "2nd";
}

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
    side === "opponent"
      ? "play-score-btn play-score-btn-opponent"
      : "play-score-btn play-score-btn-self";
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

function DrawControls({
  side,
  requestedBy,
  disabled,
  onRequest,
  onAccept,
  onDecline,
}: {
  side: PlaySide;
  requestedBy: PlaySide | null;
  disabled: boolean;
  onRequest: (side: PlaySide) => void;
  onAccept: () => void;
  onDecline: () => void;
}) {
  if (requestedBy === side) {
    return (
      <p className="play-draw-wait" role="status">
        Empate pedido. À espera da resposta.
      </p>
    );
  }
  if (requestedBy && requestedBy !== side) {
    return (
      <div className="play-draw-actions">
        <button
          type="button"
          className="play-choice play-choice-active"
          onClick={onAccept}
        >
          Aceitar empate
        </button>
        <button type="button" className="play-choice" onClick={onDecline}>
          Recusar
        </button>
      </div>
    );
  }
  return (
    <button
      type="button"
      className="play-draw-request"
      disabled={disabled}
      onClick={() => onRequest(side)}
    >
      Pedir empate
    </button>
  );
}

function ConquerFinalPointQuestion({
  side,
  onResolve,
}: {
  side: PlaySide;
  onResolve: (bothBattlefieldsScored: boolean) => void;
}) {
  return (
    <div
      className="play-conquer-question"
      role="dialog"
      aria-labelledby={`conquer-final-${side}`}
    >
      <p id={`conquer-final-${side}`} className="font-semibold">
        Os dois battlefields foram marcados neste turno?
      </p>
      <p className="text-sm">
        Sim marca o 8.º ponto. Não: compras uma carta e ficas nos 7.
      </p>
      <div className="play-draw-actions">
        <button
          type="button"
          className="play-choice play-choice-active"
          onClick={() => onResolve(true)}
        >
          Sim, marcar o ponto
        </button>
        <button
          type="button"
          className="play-choice"
          onClick={() => onResolve(false)}
        >
          Não, fico nos 7
        </button>
      </div>
    </div>
  );
}

function SidePanel({
  side,
  legend,
  firstPlayer,
  score,
  disabled,
  undoDisabled,
  requestedBy,
  pendingConquer,
  onScore,
  onUndo,
  onRequestDraw,
  onAcceptDraw,
  onDeclineDraw,
  onResolveConquer,
  onConcede,
}: {
  side: PlaySide;
  legend: string;
  firstPlayer: PlaySide | null;
  score: number;
  disabled: boolean;
  undoDisabled: boolean;
  requestedBy: PlaySide | null;
  pendingConquer: PlaySide | null;
  onScore: (side: PlaySide, method: PlayPointMethod) => void;
  onUndo: () => void;
  onRequestDraw: (side: PlaySide) => void;
  onAcceptDraw: () => void;
  onDeclineDraw: () => void;
  onResolveConquer: (bothBattlefieldsScored: boolean) => void;
  onConcede: () => void;
}) {
  const opponent = side === "opponent";
  const kicker = sideKicker(side, firstPlayer);
  const [confirmConcede, setConfirmConcede] = useState(false);
  const concedeLocked = disabled || Boolean(pendingConquer) || Boolean(requestedBy);
  useEffect(() => {
    if (concedeLocked) {
      setConfirmConcede(false);
    }
  }, [concedeLocked]);
  return (
    <section
      className={`play-side ${opponent ? "play-side-opponent" : "play-side-self"}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="play-side-kicker">{kicker}</p>
          <p className="font-display truncate">{legend}</p>
          {concedeLocked ? null : confirmConcede ? (
            <div className="play-concede-confirm">
              <span>Conceder este jogo?</span>
              <button
                type="button"
                className="play-concede-btn"
                onClick={() => {
                  setConfirmConcede(false);
                  onConcede();
                }}
              >
                Confirmar
              </button>
              <button
                type="button"
                className="play-concede-btn"
                onClick={() => setConfirmConcede(false)}
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="play-concede-btn"
              onClick={() => setConfirmConcede(true)}
            >
              Conceder
            </button>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-2">
          {pendingConquer || requestedBy ? null : (
            <button
              type="button"
              className="play-draw-request"
              disabled={disabled}
              onClick={() => onRequestDraw(side)}
            >
              Pedir empate
            </button>
          )}
          <button
            type="button"
            className="play-undo-btn"
            disabled={undoDisabled}
            onClick={onUndo}
          >
            Anular
          </button>
        </div>
      </div>
      <p
        className="play-score tabular-nums"
        aria-label={`${opponent ? "Adversário" : "Tu"}: ${score} pontos`}
      >
        {score}
      </p>
      {pendingConquer === side ? (
        <ConquerFinalPointQuestion side={side} onResolve={onResolveConquer} />
      ) : (
        <>
          <PointButtons side={side} disabled={disabled} onScore={onScore} />
          {requestedBy ? (
            <DrawControls
              side={side}
              requestedBy={requestedBy}
              disabled={disabled}
              onRequest={onRequestDraw}
              onAccept={onAcceptDraw}
              onDecline={onDeclineDraw}
            />
          ) : null}
        </>
      )}
    </section>
  );
}

function PointBallRows({
  points,
}: {
  points: PlayMatchState["games"][number]["points"];
}) {
  const opponentPoints = points.filter((point) => point.side === "opponent");
  const selfPoints = points.filter((point) => point.side === "self");

  function row(
    side: PlaySide,
    sidePoints: PlayMatchState["games"][number]["points"],
  ) {
    return (
      <ol
        className={`play-point-row ${
          side === "opponent" ? "play-point-row-opponent" : "play-point-row-self"
        }`}
        aria-label={`Pontos de ${sideLabel(side)}`}
      >
        {sidePoints.length === 0 ? (
          <li className="play-point-empty">—</li>
        ) : (
          sidePoints.map((point, index) => (
            <li
              key={point.seq}
              className={`play-point-ball ${
                side === "opponent"
                  ? "play-point-ball-opponent"
                  : "play-point-ball-self"
              }`}
              title={`${index + 1}. ${methodLabel(point.method)}`}
            >
              <span aria-hidden>{methodMark(point.method)}</span>
              <span className="sr-only">
                {index + 1}. {methodLabel(point.method)}
              </span>
            </li>
          ))
        )}
      </ol>
    );
  }

  return (
    <div className="play-point-rows">
      {row("opponent", opponentPoints)}
      {row("self", selfPoints)}
    </div>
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
    if (nextSelfBf.length !== 1 || nextOppBf.length !== 1) {
      setBetweenError("Os dois jogadores escolhem um battlefield outra vez.");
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
        escolhe quem começa. Depois os dois escolhem um battlefield.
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
                className={`play-choice ${
                  nextFirst === side ? "play-choice-active" : ""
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
            label="O teu battlefield"
            options={catalog.battlefields}
            value={nextSelfBf}
            onChange={setNextSelfBf}
          />
          <PlayNamePicker
            label="Battlefield do adversário"
            options={catalog.battlefields}
            value={nextOppBf}
            onChange={setNextOppBf}
          />
        </div>
      )}

      {betweenError ? (
        <p className="mt-3 text-sm text-danger">{betweenError}</p>
      ) : null}

      <div className="mt-5 flex flex-wrap gap-2">
        <button
          type="button"
          className="play-choice"
          disabled={!canUndoMatch(match)}
          onClick={() => onChange(undoLastPoint(match))}
        >
          Anular
        </button>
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
  onPause,
  onAbandon,
}: {
  match: PlayMatchState;
  catalog: PlayCatalog;
  saveError: string | null;
  saving: boolean;
  onChange: (next: PlayMatchState) => void;
  onExit: () => void;
  onPause: () => void;
  onAbandon: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const [fullscreen, setFullscreen] = useState(false);
  const [homeScreenHintOpen, setHomeScreenHintOpen] = useState(false);
  const timed = hasPlayTimer(match.timeLimitSeconds);

  useEffect(() => {
    document.body.dataset.playMatch = "1";
    return () => {
      delete document.body.dataset.playMatch;
    };
  }, []);

  useEffect(() => {
    if (!timed) {
      return;
    }
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [timed]);

  useEffect(() => {
    function onFs() {
      setFullscreen(Boolean(pageFullscreenElement(document)));
    }
    document.addEventListener("fullscreenchange", onFs);
    document.addEventListener("webkitfullscreenchange", onFs);
    return () => {
      document.removeEventListener("fullscreenchange", onFs);
      document.removeEventListener("webkitfullscreenchange", onFs);
    };
  }, []);

  useEffect(() => {
    if (!homeScreenHintOpen) {
      return;
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setHomeScreenHintOpen(false);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [homeScreenHintOpen]);

  const clock = snapshotPlayClock(match.startedAt, match.timeLimitSeconds, now);
  const game = currentGame(match);
  const scores = scoreGame(game);
  const wins = gamesWon(match);
  const scoringLocked =
    match.phase !== "playing" ||
    Boolean(game.pendingConquer) ||
    Boolean(match.drawRequestedBy);
  const undoDisabled = !canUndoMatch(match);
  const playing = match.phase === "playing";
  const inProgress = match.phase !== "finished";

  async function toggleFullscreen() {
    if (!canRequestPageFullscreen(document)) {
      setHomeScreenHintOpen(true);
      return;
    }
    try {
      if (pageFullscreenElement(document)) {
        await exitPageFullscreen(document);
      } else {
        await requestPageFullscreen(document);
      }
    } catch {
      setFullscreen(Boolean(pageFullscreenElement(document)));
    }
  }

  function undoSide(side: PlaySide) {
    onChange(undoSideAction(match, side));
  }

  function undoShared() {
    onChange(undoLastPoint(match));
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
        <div className="flex shrink-0 items-center gap-1">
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
          {inProgress ? (
            <PlayMatchMenu onPause={onPause} onAbandon={onAbandon} />
          ) : null}
        </div>
      </header>

      {homeScreenHintOpen ? (
        <PlayHomeScreenHintDialog
          onClose={() => setHomeScreenHintOpen(false)}
        />
      ) : null}

      {playing ? (
        <div className="play-match-stage">
          <div className="play-match-half">
            <SidePanel
              side="opponent"
              legend={match.opponentLegend}
              firstPlayer={game.firstPlayer}
              score={scores.opponent}
              disabled={scoringLocked}
              undoDisabled={!canUndoSide(match, "opponent")}
              requestedBy={match.drawRequestedBy}
              pendingConquer={game.pendingConquer}
              onScore={(side, method) => onChange(scorePoint(match, side, method))}
              onUndo={() => undoSide("opponent")}
              onRequestDraw={(side) => onChange(requestAgreedDraw(match, side))}
              onAcceptDraw={() => onChange(acceptAgreedDraw(match))}
              onDeclineDraw={() => onChange(declineAgreedDraw(match))}
              onResolveConquer={(both) =>
                onChange(resolveConquerFinalPoint(match, both))
              }
              onConcede={() => onChange(concedeGame(match, "opponent"))}
            />
          </div>

          <div className="play-match-center">
            <div
              className={
                timed ? "play-clock-slot" : "play-clock-slot play-clock-slot-untimed"
              }
            >
              {timed ? (
                <div
                  className={`play-clock-rotated ${
                    clock.expired ? "play-clock-overtime" : ""
                  }`}
                >
                  <p
                    className="font-hero text-2xl tabular-nums"
                    aria-live="polite"
                  >
                    {clock.label}
                  </p>
                  {clock.expired ? (
                    <p className="text-xs font-semibold">Tempo esgotado</p>
                  ) : (
                    <p className="text-xs text-muted">Jogo {game.index}</p>
                  )}
                </div>
              ) : (
                <p className="text-xs text-muted">Jogo {game.index}</p>
              )}
            </div>
            <div className="play-center-track">
              <PointBallRows points={game.points} />
              {timed && clock.expired ? (
                <button
                  type="button"
                  className="btn-primary play-end-time-btn"
                  disabled={Boolean(game.pendingConquer)}
                  onClick={() =>
                    onChange(endGameAfterTime(match, Date.now(), true))
                  }
                >
                  Terminar jogo
                </button>
              ) : null}
            </div>
          </div>

          <div className="play-match-half">
            <SidePanel
              side="self"
              legend={match.selfLegend}
              firstPlayer={game.firstPlayer}
              score={scores.self}
              disabled={scoringLocked}
              undoDisabled={!canUndoSide(match, "self")}
              requestedBy={match.drawRequestedBy}
              pendingConquer={game.pendingConquer}
              onScore={(side, method) => onChange(scorePoint(match, side, method))}
              onUndo={() => undoSide("self")}
              onRequestDraw={(side) => onChange(requestAgreedDraw(match, side))}
              onAcceptDraw={() => onChange(acceptAgreedDraw(match))}
              onDeclineDraw={() => onChange(declineAgreedDraw(match))}
              onResolveConquer={(both) =>
                onChange(resolveConquerFinalPoint(match, both))
              }
              onConcede={() => onChange(concedeGame(match, "self"))}
            />
          </div>
        </div>
      ) : match.phase === "between_games" ? (
        <>
          <div className="flex items-center justify-center gap-3 border-b border-border px-3 py-2">
            {timed ? (
              <>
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
              </>
            ) : (
              <p className="text-sm text-muted">Jogo {game.index}</p>
            )}
          </div>
          <BetweenGamesPanel match={match} catalog={catalog} onChange={onChange} />
        </>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col overflow-auto p-4">
          {timed ? (
            <>
              <p
                className={`font-hero text-3xl tabular-nums ${
                  clock.expired ? "play-clock-overtime" : ""
                }`}
                aria-live="polite"
              >
                {clock.label}
              </p>
              {clock.expired ? (
                <p className="mt-1 text-sm font-semibold text-brand-amber">Tempo esgotado</p>
              ) : null}
            </>
          ) : null}
          <p className="mt-4 font-display">
            {match.result ? resultLabel(match.result) : "Partida terminada"}
          </p>
          <p className="mt-1 text-sm text-muted">
            Jogos {wins.self}–{wins.opponent}. {match.selfLegend} {scores.self}–
            {scores.opponent} {match.opponentLegend}
            {game.drawn
              ? " · este jogo ficou empatado"
              : game.endReason === "concede"
                ? " · este jogo foi concedido"
                : ""}
            . A partida fica no
            histórico deste separador.
          </p>
          <div className="mt-4">
            <PointBallRows points={game.points} />
          </div>
          {saveError ? <p className="mt-2 text-sm text-danger">{saveError}</p> : null}
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              className="play-choice"
              disabled={undoDisabled}
              onClick={undoShared}
            >
              Anular
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={onExit}
              disabled={saving}
            >
              {saving ? "A guardar…" : saveError ? "Tentar guardar outra vez" : "Voltar ao Play"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
