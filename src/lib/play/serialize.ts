import { snapshotPlayClock } from "@/lib/play/clock";
import { gamesWon, scoreGame } from "@/lib/play/match";
import type { PlayMatchState, SavedPlayMatch } from "@/lib/play/types";

export function toSavedPlayMatch(
  match: PlayMatchState,
  now = Date.now(),
): SavedPlayMatch {
  if (match.phase !== "finished" || !match.result || match.endedAt === null) {
    throw new Error("Só se guardam partidas terminadas");
  }
  const wins = gamesWon(match);
  const clock = snapshotPlayClock(
    match.startedAt,
    match.timeLimitSeconds,
    match.endedAt ?? now,
  );
  return {
    id: match.id,
    game: match.game,
    format: match.format,
    timeLimitSeconds: match.timeLimitSeconds,
    selfLegend: match.selfLegend,
    opponentLegend: match.opponentLegend,
    firstPlayer: match.games[0]?.firstPlayer ?? null,
    result: match.result,
    selfGamesWon: wins.self,
    opponentGamesWon: wins.opponent,
    startedAt: new Date(match.startedAt).toISOString(),
    endedAt: new Date(match.endedAt).toISOString(),
    overtimeSeconds: clock.overtimeSeconds,
    games: match.games.map((game) => {
      const scores = scoreGame(game);
      return {
        index: game.index,
        selfBattlefields: game.selfBattlefields,
        opponentBattlefields: game.opponentBattlefields,
        firstPlayer: game.firstPlayer,
        winner: game.winner,
        selfScore: scores.self,
        opponentScore: scores.opponent,
        endReason: game.endReason,
        points: game.points,
      };
    }),
  };
}
