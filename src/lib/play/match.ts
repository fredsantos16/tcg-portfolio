import {
  DEFAULT_TIME_LIMIT_SECONDS,
  MAX_BATTLEFIELDS_PER_PLAYER,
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
  if (self.length === 0 || opponent.length === 0) {
    throw new Error("Cada jogador precisa de pelo menos um battlefield");
  }
  return {
    index,
    selfBattlefields: self,
    opponentBattlefields: opponent,
    firstPlayer,
    points: [],
    winner: null,
  };
}

export function createMatch(
  setup: PlayMatchSetup,
  options?: { id?: string; startedAt?: number },
): PlayMatchState {
  const timeLimitSeconds = clampTimeLimitSeconds(
    setup.timeLimitSeconds || DEFAULT_TIME_LIMIT_SECONDS,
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

function settleAfterGame(match: PlayMatchState, endedAt: number): PlayMatchState {
  const wins = gamesWon(match);
  const result = matchResultFromWins(match.format, wins);
  if (result) {
    return { ...match, phase: "finished", result, endedAt };
  }
  if (match.format === "bo1") {
    return { ...match, phase: "finished", result: result ?? "draw", endedAt };
  }
  return { ...match, phase: "between_games" };
}

export function scorePoint(
  match: PlayMatchState,
  side: PlaySide,
  method: PlayPointMethod,
  now = Date.now(),
): PlayMatchState {
  if (match.phase !== "playing") {
    return match;
  }
  const game = currentGame(match);
  if (game.winner) {
    return match;
  }
  const point: PlayPointEvent = {
    seq: game.points.length + 1,
    side,
    method,
  };
  const nextGame: PlayGameState = {
    ...game,
    points: [...game.points, point],
  };
  const scores = scoreGame(nextGame);
  const reached =
    (side === "self" && scores.self >= RIFTBOUND_VICTORY_SCORE) ||
    (side === "opponent" && scores.opponent >= RIFTBOUND_VICTORY_SCORE);
  if (!reached) {
    return withUpdatedGame(match, nextGame);
  }
  nextGame.winner = side;
  return settleAfterGame(withUpdatedGame(match, nextGame), now);
}

export function undoLastPoint(match: PlayMatchState): PlayMatchState {
  if (match.games.length === 0) {
    return match;
  }

  if (match.phase === "between_games" || match.phase === "finished") {
    const last = currentGame(match);
    if (last.points.length === 0) {
      return match;
    }
    const reopened: PlayGameState = {
      ...last,
      points: last.points.slice(0, -1),
      winner: null,
    };
    return {
      ...withUpdatedGame(match, reopened),
      phase: "playing",
      result: null,
      endedAt: null,
    };
  }

  const game = currentGame(match);
  if (game.points.length === 0) {
    if (match.games.length === 1) {
      return match;
    }
    const previous = match.games[match.games.length - 2];
    if (!previous || previous.points.length === 0) {
      return match;
    }
    const reopenedPrevious: PlayGameState = {
      ...previous,
      points: previous.points.slice(0, -1),
      winner: null,
    };
    return {
      ...match,
      games: [...match.games.slice(0, -2), reopenedPrevious],
      phase: "playing",
      result: null,
      endedAt: null,
    };
  }

  return withUpdatedGame(match, {
    ...game,
    points: game.points.slice(0, -1),
    winner: null,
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
  if (!last.winner) {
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
  };
}

export function declareDraw(
  match: PlayMatchState,
  now: number,
  timeExpired: boolean,
): PlayMatchState {
  if (!timeExpired || match.phase === "finished") {
    return match;
  }
  return {
    ...match,
    phase: "finished",
    result: "draw",
    endedAt: now,
  };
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
