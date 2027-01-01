import {
  DEFAULT_TIME_LIMIT_SECONDS,
  MAX_BATTLEFIELDS_PER_PLAYER,
  REQUIRED_BATTLEFIELDS_PER_PLAYER,
  RIFTBOUND_FINAL_POINT_SCORE,
  RIFTBOUND_TIME_WIN_LEAD,
  RIFTBOUND_VICTORY_SCORE,
  type PlayFormat,
  type PlayGameState,
  type PlayMatchResult,
  type PlayMatchSetup,
  type PlayMatchState,
  type PlayPointEvent,
  type PlayPointMethod,
  type PlaySide,
} from "@/lib/play/types";
import { clampTimeLimitSeconds } from "@/lib/play/clock";

export function otherSide(side: PlaySide): PlaySide {
  return side === "self" ? "opponent" : "self";
}

export function gamesNeededToWin(format: PlayFormat): number {
  return format === "bo3" ? 2 : 1;
}

export function scoreGame(game: PlayGameState): {
  self: number;
  opponent: number;
} {
  let self = 0;
  let opponent = 0;
  for (const point of game.points) {
    if (point.side === "self") {
      self += 1;
    } else {
      opponent += 1;
    }
  }
  return { self, opponent };
}

export function gamesWon(match: PlayMatchState): {
  self: number;
  opponent: number;
} {
  let self = 0;
  let opponent = 0;
  for (const game of match.games) {
    if (game.winner === "self") {
      self += 1;
    } else if (game.winner === "opponent") {
      opponent += 1;
    }
  }
  return { self, opponent };
}

export function currentGame(match: PlayMatchState): PlayGameState {
  const game = match.games[match.games.length - 1];
  if (!game) {
    throw new Error("Match has no games");
  }
  return game;
}

export function matchResultFromWins(
  format: PlayFormat,
  wins: { self: number; opponent: number },
): PlayMatchResult | null {
  const needed = gamesNeededToWin(format);
  if (wins.self >= needed && wins.self > wins.opponent) {
    return "win";
  }
  if (wins.opponent >= needed && wins.opponent > wins.self) {
    return "loss";
  }
  return null;
}

export function matchResultAfterDrawnGame(wins: {
  self: number;
  opponent: number;
}): PlayMatchResult {
  if (wins.self > wins.opponent) {
    return "win";
  }
  if (wins.opponent > wins.self) {
    return "loss";
  }
  return "draw";
}

export function needsConquerFinalPointQuestion(
  game: PlayGameState,
  side: PlaySide,
  method: PlayPointMethod,
): boolean {
  if (method !== "conquer") {
    return false;
  }
  const scores = scoreGame(game);
  const current = side === "self" ? scores.self : scores.opponent;
  return current === RIFTBOUND_FINAL_POINT_SCORE;
}

function normalizeNames(names: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of names) {
    const name = raw.trim();
    if (!name) {
      continue;
    }
    const key = name.toLocaleLowerCase("en");
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(name);
    if (result.length >= MAX_BATTLEFIELDS_PER_PLAYER) {
      break;
    }
  }
  return result;
}

function requireLegend(name: string, label: string): string {
  const trimmed = name.trim();
  if (!trimmed) {
    throw new Error(`${label} em falta`);
  }
  return trimmed;
}

function newGame(
  index: number,
  selfBattlefields: string[],
  opponentBattlefields: string[],
  firstPlayer: PlaySide | null,
): PlayGameState {
  const self = normalizeNames(selfBattlefields);
  const opponent = normalizeNames(opponentBattlefields);
  if (
    self.length !== REQUIRED_BATTLEFIELDS_PER_PLAYER ||
    opponent.length !== REQUIRED_BATTLEFIELDS_PER_PLAYER
  ) {
    throw new Error("Cada jogador escolhe um battlefield");
  }
  return {
    index,
    selfBattlefields: self,
    opponentBattlefields: opponent,
    firstPlayer,
    points: [],
    winner: null,
    drawn: false,
    endReason: null,
    pendingConquer: null,
  };
}

export function createMatch(
  setup: PlayMatchSetup,
  options?: { id?: string; startedAt?: number },
): PlayMatchState {
  const timeLimitSeconds = clampTimeLimitSeconds(
    Number.isFinite(setup.timeLimitSeconds)
      ? setup.timeLimitSeconds
      : DEFAULT_TIME_LIMIT_SECONDS,
  );
  return {
    id: options?.id ?? crypto.randomUUID(),
    game: setup.game,
    format: setup.format,
    timeLimitSeconds,
    startedAt: options?.startedAt ?? Date.now(),
    selfLegend: requireLegend(setup.selfLegend, "A tua legend"),
    opponentLegend: requireLegend(setup.opponentLegend, "A legend do adversário"),
    games: [
      newGame(
        1,
        setup.selfBattlefields,
        setup.opponentBattlefields,
        setup.firstPlayer,
      ),
    ],
    phase: "playing",
    result: null,
    endedAt: null,
    drawRequestedBy: null,
  };
}

function withUpdatedGame(
  match: PlayMatchState,
  game: PlayGameState,
): PlayMatchState {
  return {
    ...match,
    games: match.games.map((entry, index) =>
      index === match.games.length - 1 ? game : entry,
    ),
  };
}

function endedWithoutVictoryScore(
  reason: PlayGameState["endReason"],
): boolean {
  return reason === "time" || reason === "agreed_draw" || reason === "concede";
}

function scoringBlocked(match: PlayMatchState, game: PlayGameState): boolean {
  return (
    match.phase !== "playing" ||
    Boolean(game.winner) ||
    game.drawn ||
    Boolean(game.pendingConquer) ||
    Boolean(match.drawRequestedBy)
  );
}

function settleAfterWonGame(
  match: PlayMatchState,
  endedAt: number,
): PlayMatchState {
  const wins = gamesWon(match);
  const result = matchResultFromWins(match.format, wins);
  if (result) {
    return { ...match, phase: "finished", result, endedAt, drawRequestedBy: null };
  }
  if (match.format === "bo1") {
    return {
      ...match,
      phase: "finished",
      result: "draw",
      endedAt,
      drawRequestedBy: null,
    };
  }
  return { ...match, phase: "between_games", drawRequestedBy: null };
}

function settleAfterDrawnGame(
  match: PlayMatchState,
  endedAt: number,
): PlayMatchState {
  const result = matchResultAfterDrawnGame(gamesWon(match));
  return {
    ...match,
    phase: "finished",
    result,
    endedAt,
    drawRequestedBy: null,
  };
}

function applyScoredPoint(
  match: PlayMatchState,
  side: PlaySide,
  method: PlayPointMethod,
  now: number,
): PlayMatchState {
  const game = currentGame(match);
  const point: PlayPointEvent = {
    seq: game.points.length + 1,
    side,
    method,
  };
  const nextGame: PlayGameState = {
    ...game,
    points: [...game.points, point],
    pendingConquer: null,
  };
  const scores = scoreGame(nextGame);
  const reached =
    (side === "self" && scores.self >= RIFTBOUND_VICTORY_SCORE) ||
    (side === "opponent" && scores.opponent >= RIFTBOUND_VICTORY_SCORE);
  if (!reached) {
    return withUpdatedGame(match, nextGame);
  }
  nextGame.winner = side;
  nextGame.drawn = false;
  nextGame.endReason = "victory_score";
  return settleAfterWonGame(withUpdatedGame(match, nextGame), now);
}

export function scorePoint(
  match: PlayMatchState,
  side: PlaySide,
  method: PlayPointMethod,
  now = Date.now(),
): PlayMatchState {
  const game = currentGame(match);
  if (scoringBlocked(match, game)) {
    return match;
  }
  if (needsConquerFinalPointQuestion(game, side, method)) {
    return withUpdatedGame(match, { ...game, pendingConquer: side });
  }
  return applyScoredPoint(match, side, method, now);
}

export function resolveConquerFinalPoint(
  match: PlayMatchState,
  bothBattlefieldsScored: boolean,
  now = Date.now(),
): PlayMatchState {
  if (match.phase !== "playing") {
    return match;
  }
  const game = currentGame(match);
  const side = game.pendingConquer;
  if (!side || game.winner || game.drawn) {
    return match;
  }
  if (!bothBattlefieldsScored) {
    return withUpdatedGame(
      { ...match, drawRequestedBy: null },
      { ...game, pendingConquer: null },
    );
  }
  return applyScoredPoint(
    { ...match, drawRequestedBy: null },
    side,
    "conquer",
    now,
  );
}

function reopenGame(game: PlayGameState): PlayGameState {
  return {
    ...game,
    winner: null,
    drawn: false,
    endReason: null,
    pendingConquer: null,
  };
}

export function undoLastPoint(match: PlayMatchState): PlayMatchState {
  if (match.games.length === 0) {
    return match;
  }

  const game = currentGame(match);

  if (game.pendingConquer) {
    return withUpdatedGame(match, { ...game, pendingConquer: null });
  }

  if (match.drawRequestedBy && match.phase === "playing") {
    return { ...match, drawRequestedBy: null };
  }

  if (match.phase === "between_games" || match.phase === "finished") {
    if (endedWithoutVictoryScore(game.endReason)) {
      return {
        ...withUpdatedGame(match, reopenGame(game)),
        phase: "playing",
        result: null,
        endedAt: null,
        drawRequestedBy: null,
      };
    }
    if (game.points.length === 0) {
      return match;
    }
    const reopened: PlayGameState = {
      ...reopenGame(game),
      points: game.points.slice(0, -1),
    };
    return {
      ...withUpdatedGame(match, reopened),
      phase: "playing",
      result: null,
      endedAt: null,
      drawRequestedBy: null,
    };
  }

  if (game.points.length === 0) {
    if (match.games.length === 1) {
      return match;
    }
    const previous = match.games[match.games.length - 2];
    if (!previous) {
      return match;
    }
    if (endedWithoutVictoryScore(previous.endReason)) {
      return {
        ...match,
        games: [...match.games.slice(0, -2), reopenGame(previous)],
        phase: "playing",
        result: null,
        endedAt: null,
        drawRequestedBy: null,
      };
    }
    if (previous.points.length === 0) {
      return match;
    }
    const reopenedPrevious: PlayGameState = {
      ...reopenGame(previous),
      points: previous.points.slice(0, -1),
    };
    return {
      ...match,
      games: [...match.games.slice(0, -2), reopenedPrevious],
      phase: "playing",
      result: null,
      endedAt: null,
      drawRequestedBy: null,
    };
  }

  return withUpdatedGame(match, {
    ...game,
    points: game.points.slice(0, -1),
    winner: null,
    drawn: false,
    endReason: null,
    pendingConquer: null,
  });
}

export function startNextGame(
  match: PlayMatchState,
  next: {
    firstPlayer: PlaySide;
    selfBattlefields: string[];
    opponentBattlefields: string[];
  },
): PlayMatchState {
  if (match.phase !== "between_games") {
    return match;
  }
  const last = currentGame(match);
  if (!last.winner || last.drawn) {
    return match;
  }
  return {
    ...match,
    games: [
      ...match.games,
      newGame(
        last.index + 1,
        next.selfBattlefields,
        next.opponentBattlefields,
        next.firstPlayer,
      ),
    ],
    phase: "playing",
    drawRequestedBy: null,
  };
}

export function requestAgreedDraw(
  match: PlayMatchState,
  side: PlaySide,
): PlayMatchState {
  if (match.phase !== "playing") {
    return match;
  }
  const game = currentGame(match);
  if (game.winner || game.drawn || game.pendingConquer || match.drawRequestedBy) {
    return match;
  }
  return { ...match, drawRequestedBy: side };
}

export function declineAgreedDraw(match: PlayMatchState): PlayMatchState {
  if (match.phase !== "playing" || !match.drawRequestedBy) {
    return match;
  }
  return { ...match, drawRequestedBy: null };
}

export function acceptAgreedDraw(
  match: PlayMatchState,
  now = Date.now(),
): PlayMatchState {
  if (match.phase !== "playing" || !match.drawRequestedBy) {
    return match;
  }
  const game = currentGame(match);
  if (game.winner || game.drawn || game.pendingConquer) {
    return match;
  }
  const drawnGame: PlayGameState = {
    ...game,
    winner: null,
    drawn: true,
    endReason: "agreed_draw",
    pendingConquer: null,
  };
  return settleAfterDrawnGame(withUpdatedGame(match, drawnGame), now);
}

export function concedeGame(
  match: PlayMatchState,
  side: PlaySide,
  now = Date.now(),
): PlayMatchState {
  if (match.phase !== "playing") {
    return match;
  }
  const game = currentGame(match);
  if (game.winner || game.drawn || game.pendingConquer || match.drawRequestedBy) {
    return match;
  }
  const conceded: PlayGameState = {
    ...game,
    winner: otherSide(side),
    drawn: false,
    endReason: "concede",
    pendingConquer: null,
  };
  return settleAfterWonGame(
    { ...withUpdatedGame(match, conceded), drawRequestedBy: null },
    now,
  );
}

export function endGameAfterTime(
  match: PlayMatchState,
  now: number,
  timeExpired: boolean,
): PlayMatchState {
  if (!timeExpired || match.phase !== "playing" || match.timeLimitSeconds <= 0) {
    return match;
  }
  const game = currentGame(match);
  if (game.winner || game.drawn || game.pendingConquer) {
    return match;
  }
  const scores = scoreGame(game);
  const lead = scores.self - scores.opponent;
  if (Math.abs(lead) >= RIFTBOUND_TIME_WIN_LEAD) {
    const winner: PlaySide = lead > 0 ? "self" : "opponent";
    const wonGame: PlayGameState = {
      ...game,
      winner,
      drawn: false,
      endReason: "time",
      pendingConquer: null,
    };
    return settleAfterWonGame(
      { ...withUpdatedGame(match, wonGame), drawRequestedBy: null },
      now,
    );
  }
  const drawnGame: PlayGameState = {
    ...game,
    winner: null,
    drawn: true,
    endReason: "time",
    pendingConquer: null,
  };
  return settleAfterDrawnGame(withUpdatedGame(match, drawnGame), now);
}

export function lastGameLoser(match: PlayMatchState): PlaySide | null {
  const last = match.games[match.games.length - 1];
  if (!last?.winner) {
    return null;
  }
  return otherSide(last.winner);
}

export function usedBattlefields(
  match: PlayMatchState,
  side: PlaySide,
): string[] {
  const names: string[] = [];
  for (const game of match.games) {
    const list =
      side === "self" ? game.selfBattlefields : game.opponentBattlefields;
    names.push(...list);
  }
  return names;
}

export function canUndoMatch(match: PlayMatchState): boolean {
  const game = currentGame(match);
  if (game.pendingConquer || match.drawRequestedBy) {
    return true;
  }
  if (endedWithoutVictoryScore(game.endReason)) {
    return true;
  }
  if (game.points.length > 0) {
    return true;
  }
  if (match.games.length < 2) {
    return false;
  }
  const previous = match.games[match.games.length - 2];
  if (!previous) {
    return false;
  }
  return (
    previous.points.length > 0 ||
    endedWithoutVictoryScore(previous.endReason)
  );
}

function lastPointSide(game: PlayGameState): PlaySide | null {
  const last = game.points[game.points.length - 1];
  return last?.side ?? null;
}

/** Cada lado só anula o próprio último ponto, a própria pergunta de Conquer ou o próprio pedido de empate. */
export function canUndoSide(match: PlayMatchState, side: PlaySide): boolean {
  if (match.phase !== "playing") {
    return false;
  }
  const game = currentGame(match);
  if (game.pendingConquer) {
    return game.pendingConquer === side;
  }
  if (match.drawRequestedBy) {
    return match.drawRequestedBy === side;
  }
  if (game.points.length > 0) {
    return lastPointSide(game) === side;
  }
  if (match.games.length < 2) {
    return false;
  }
  const previous = match.games[match.games.length - 2];
  if (!previous) {
    return false;
  }
  if (endedWithoutVictoryScore(previous.endReason)) {
    return true;
  }
  return lastPointSide(previous) === side;
}

export function undoSideAction(
  match: PlayMatchState,
  side: PlaySide,
): PlayMatchState {
  if (!canUndoSide(match, side)) {
    return match;
  }
  return undoLastPoint(match);
}
