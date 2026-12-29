import {
  PLAY_GAME_END_REASONS,
  PLAY_SIDES,
  type PlayGameEndReason,
  type PlayGameState,
  type PlayMatchState,
  type PlaySide,
} from "@/lib/play/types";

function isPlaySide(value: unknown): value is PlaySide {
  return PLAY_SIDES.includes(value as PlaySide);
}

function isEndReason(value: unknown): value is PlayGameEndReason {
  return PLAY_GAME_END_REASONS.includes(value as PlayGameEndReason);
}

function normalizeGame(
  game: PlayGameState,
  match: PlayMatchState,
  isLast: boolean,
): PlayGameState {
  const winner = isPlaySide(game.winner) ? game.winner : null;
  const drawn =
    Boolean(game.drawn) ||
    (isLast && match.phase === "finished" && winner === null);
  const endReason = isEndReason(game.endReason)
    ? game.endReason
    : winner
      ? "victory_score"
      : drawn
        ? match.result === "draw"
          ? "agreed_draw"
          : "time"
        : null;
  return {
    ...game,
    winner,
    drawn,
    endReason: winner || drawn ? endReason : null,
    pendingConquer: isPlaySide(game.pendingConquer) ? game.pendingConquer : null,
    points: Array.isArray(game.points) ? game.points : [],
  };
}

/** Completa partidas antigas no `localStorage` com os campos novos. */
export function normalizeStoredMatch(match: PlayMatchState): PlayMatchState {
  const games = match.games.map((game, index) =>
    normalizeGame(game, match, index === match.games.length - 1),
  );
  return {
    ...match,
    games,
    drawRequestedBy: isPlaySide(match.drawRequestedBy)
      ? match.drawRequestedBy
      : null,
  };
}
