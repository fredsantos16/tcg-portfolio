import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import {
  playMatchGames,
  playMatches,
  playMatchPoints,
  printings,
} from "@/db/schema";
import { uniqueCanonicalNames } from "@/lib/play/canonical-name";
import {
  RIFTBOUND_BATTLEFIELD_NAMES,
  RIFTBOUND_LEGEND_NAMES,
} from "@/lib/play/riftbound-names";
import {
  PLAY_GAME_END_REASONS,
  type PlayCatalog,
  type PlayGameEndReason,
  type SavedPlayMatch,
} from "@/lib/play/types";

function isPlayGameEndReason(value: unknown): value is PlayGameEndReason {
  return PLAY_GAME_END_REASONS.includes(value as PlayGameEndReason);
}

export async function listPlayCatalog(): Promise<PlayCatalog> {
  const db = getDb();
  const rows = await db
    .select({
      name: printings.name,
      cardType: printings.cardType,
    })
    .from(printings)
    .where(eq(printings.game, "riftbound"));

  const legends = uniqueCanonicalNames(
    rows.filter((row) => row.cardType === "Legend").map((row) => row.name),
  );
  const battlefields = uniqueCanonicalNames(
    rows
      .filter((row) => row.cardType === "Battlefield")
      .map((row) => row.name),
  );

  return {
    legends: legends.length > 0 ? legends : [...RIFTBOUND_LEGEND_NAMES],
    battlefields:
      battlefields.length > 0 ? battlefields : [...RIFTBOUND_BATTLEFIELD_NAMES],
  };
}

export async function listSavedPlayMatches(
  userId: string,
): Promise<SavedPlayMatch[]> {
  const db = getDb();
  const matches = await db
    .select()
    .from(playMatches)
    .where(
      and(eq(playMatches.userId, userId), eq(playMatches.status, "completed")),
    )
    .orderBy(desc(playMatches.endedAt), desc(playMatches.createdAt));

  if (matches.length === 0) {
    return [];
  }

  const matchIds = matches.map((match) => match.id);
  const games = await db
    .select()
    .from(playMatchGames)
    .where(inArray(playMatchGames.matchId, matchIds));
  const gameIds = games.map((game) => game.id);
  const points =
    gameIds.length === 0
      ? []
      : await db
          .select()
          .from(playMatchPoints)
          .where(inArray(playMatchPoints.gameId, gameIds));

  const pointsByGame = new Map<string, typeof points>();
  for (const point of points) {
    const list = pointsByGame.get(point.gameId) ?? [];
    list.push(point);
    pointsByGame.set(point.gameId, list);
  }

  const gamesByMatch = new Map<string, typeof games>();
  for (const game of games) {
    const list = gamesByMatch.get(game.matchId) ?? [];
    list.push(game);
    gamesByMatch.set(game.matchId, list);
  }

  return matches.flatMap((match) => {
    if (!match.result || !match.endedAt) {
      return [];
    }
    const matchGames = (gamesByMatch.get(match.id) ?? []).sort(
      (a, b) => a.gameIndex - b.gameIndex,
    );
    return [
      {
        id: match.id,
        game: match.game,
        format: match.format,
        timeLimitSeconds: match.timeLimitSeconds,
        selfLegend: match.selfLegend,
        opponentLegend: match.opponentLegend,
        firstPlayer: match.firstPlayer,
        result: match.result,
        selfGamesWon: match.selfGamesWon,
        opponentGamesWon: match.opponentGamesWon,
        startedAt: match.startedAt.toISOString(),
        endedAt: match.endedAt.toISOString(),
        overtimeSeconds: match.overtimeSeconds,
        games: matchGames.map((game) => ({
          index: game.gameIndex,
          selfBattlefields: game.selfBattlefields,
          opponentBattlefields: game.opponentBattlefields,
          firstPlayer: game.firstPlayer,
          winner: game.winner,
          selfScore: game.selfScore,
          opponentScore: game.opponentScore,
          endReason: isPlayGameEndReason(game.endReason) ? game.endReason : null,
          points: (pointsByGame.get(game.id) ?? [])
            .sort((a, b) => a.seq - b.seq)
            .map((point) => ({
              seq: point.seq,
              side: point.side,
              method: point.method,
            })),
        })),
      } satisfies SavedPlayMatch,
    ];
  });
}

export async function saveCompletedPlayMatch(
  userId: string,
  match: SavedPlayMatch,
): Promise<void> {
  const db = getDb();
  await db.transaction(async (tx) => {
    const existing = await tx
      .select({ id: playMatches.id, userId: playMatches.userId })
      .from(playMatches)
      .where(eq(playMatches.id, match.id))
      .limit(1);
    if (existing[0] && existing[0].userId !== userId) {
      throw new Error("Match belongs to another user");
    }
    if (existing[0]) {
      await tx.delete(playMatches).where(eq(playMatches.id, match.id));
    }

    await tx.insert(playMatches).values({
      id: match.id,
      userId,
      game: match.game,
      format: match.format,
      status: "completed",
      timeLimitSeconds: match.timeLimitSeconds,
      selfLegend: match.selfLegend,
      opponentLegend: match.opponentLegend,
      firstPlayer: match.firstPlayer,
      result: match.result,
      selfGamesWon: match.selfGamesWon,
      opponentGamesWon: match.opponentGamesWon,
      overtimeSeconds: match.overtimeSeconds,
      startedAt: new Date(match.startedAt),
      endedAt: new Date(match.endedAt),
    });

    for (const game of match.games) {
      const [inserted] = await tx
        .insert(playMatchGames)
        .values({
          matchId: match.id,
          gameIndex: game.index,
          selfBattlefields: game.selfBattlefields,
          opponentBattlefields: game.opponentBattlefields,
          firstPlayer: game.firstPlayer,
          winner: game.winner,
          selfScore: game.selfScore,
          opponentScore: game.opponentScore,
          endReason: game.endReason,
        })
        .returning({ id: playMatchGames.id });
      if (!inserted) {
        throw new Error("Failed to save game");
      }
      if (game.points.length > 0) {
        await tx.insert(playMatchPoints).values(
          game.points.map((point) => ({
            gameId: inserted.id,
            seq: point.seq,
            side: point.side,
            method: point.method,
          })),
        );
      }
    }
  });
}
