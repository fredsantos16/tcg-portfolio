import { z } from "zod";
import { isGameSlug } from "@/lib/games";
import { gamesNeededToWin, scoreGame } from "@/lib/play/match";
import {
  MAX_BATTLEFIELDS_PER_PLAYER,
  PLAY_FORMATS,
  PLAY_GAME_END_REASONS,
  PLAY_POINT_METHODS,
  PLAY_SIDES,
  RIFTBOUND_TIME_WIN_LEAD,
  RIFTBOUND_VICTORY_SCORE,
  type SavedPlayMatch,
} from "@/lib/play/types";
import { isUuid } from "@/lib/uuid";

const sideSchema = z.enum(PLAY_SIDES);
const methodSchema = z.enum(PLAY_POINT_METHODS);

const pointSchema = z.object({
  seq: z.number().int().positive(),
  side: sideSchema,
  method: methodSchema,
});

const gameSchema = z.object({
  index: z.number().int().positive(),
  selfBattlefields: z
    .array(z.string().trim().min(1).max(120))
    .min(1)
    .max(MAX_BATTLEFIELDS_PER_PLAYER),
  opponentBattlefields: z
    .array(z.string().trim().min(1).max(120))
    .min(1)
    .max(MAX_BATTLEFIELDS_PER_PLAYER),
  firstPlayer: sideSchema.nullable(),
  winner: sideSchema.nullable(),
  selfScore: z.number().int().min(0).max(99),
  opponentScore: z.number().int().min(0).max(99),
  endReason: z.enum(PLAY_GAME_END_REASONS).nullable().optional(),
  points: z.array(pointSchema).max(200),
});

export const savedPlayMatchSchema = z.object({
  id: z.string().refine(isUuid, "id inválido"),
  game: z.string().refine(isGameSlug, "jogo inválido"),
  format: z.enum(PLAY_FORMATS),
  timeLimitSeconds: z.number().int().min(0).max(3 * 60 * 60),
  selfLegend: z.string().trim().min(1).max(120),
  opponentLegend: z.string().trim().min(1).max(120),
  firstPlayer: sideSchema.nullable(),
  result: z.enum(["win", "loss", "draw"]),
  selfGamesWon: z.number().int().min(0).max(3),
  opponentGamesWon: z.number().int().min(0).max(3),
  startedAt: z.string().datetime(),
  endedAt: z.string().datetime(),
  overtimeSeconds: z.number().int().min(0).max(24 * 60 * 60),
  games: z.array(gameSchema).min(1).max(3),
});

export function parseSavedPlayMatch(input: unknown): SavedPlayMatch {
  const parsed = savedPlayMatchSchema.parse(input);
  const match: SavedPlayMatch = {
    ...parsed,
    games: parsed.games.map((game) => ({
      ...game,
      endReason: game.endReason ?? null,
    })),
  };
  assertSavedMatchIntegrity(match);
  return match;
}

function gameScoreState(game: SavedPlayMatch["games"][number]) {
  return {
    index: game.index,
    selfBattlefields: game.selfBattlefields,
    opponentBattlefields: game.opponentBattlefields,
    firstPlayer: game.firstPlayer,
    points: game.points,
    winner: game.winner,
    drawn: game.winner === null,
    endReason: game.endReason ?? null,
    pendingConquer: null,
  };
}

function assertWinnerScore(
  winnerScore: number,
  loserScore: number,
) {
  if (winnerScore <= loserScore) {
    throw new Error("O vencedor do jogo precisa de mais pontos");
  }
  if (winnerScore >= RIFTBOUND_VICTORY_SCORE) {
    return;
  }
  if (winnerScore < loserScore + RIFTBOUND_TIME_WIN_LEAD) {
    throw new Error("Jogo ganho sem chegar a 8 nem ter vantagem de 2");
  }
}

function assertSavedMatchIntegrity(match: SavedPlayMatch) {
  let selfWins = 0;
  let opponentWins = 0;
  let drawnGames = 0;

  match.games.forEach((game, offset) => {
    if (game.index !== offset + 1) {
      throw new Error("Índice de jogo inválido");
    }
    game.points.forEach((point, pointOffset) => {
      if (point.seq !== pointOffset + 1) {
        throw new Error("Sequência de pontos inválida");
      }
    });
    const scores = scoreGame(gameScoreState(game));
    if (scores.self !== game.selfScore || scores.opponent !== game.opponentScore) {
      throw new Error("Pontuação do jogo não coincide com o histórico");
    }
    if (scores.self >= RIFTBOUND_VICTORY_SCORE && scores.opponent >= RIFTBOUND_VICTORY_SCORE) {
      throw new Error("Os dois jogadores não podem chegar a 8");
    }
    if (game.endReason === "concede" && !game.winner) {
      throw new Error("Um jogo concedido precisa de vencedor");
    }
    if (game.winner === "self") {
      if (game.endReason !== "concede") {
        assertWinnerScore(scores.self, scores.opponent);
      }
      selfWins += 1;
    } else if (game.winner === "opponent") {
      if (game.endReason !== "concede") {
        assertWinnerScore(scores.opponent, scores.self);
      }
      opponentWins += 1;
    } else {
      drawnGames += 1;
      if (offset !== match.games.length - 1) {
        throw new Error("Só o último jogo pode ficar empatado");
      }
    }
  });

  if (selfWins !== match.selfGamesWon || opponentWins !== match.opponentGamesWon) {
    throw new Error("Vitórias de jogo não coincidem");
  }

  const needed = gamesNeededToWin(match.format);
  if (match.format === "bo1" && match.games.length !== 1) {
    throw new Error("Best of 1 só tem um jogo");
  }

  if (drawnGames > 1) {
    throw new Error("A partida só pode ter um jogo empatado");
  }

  if (drawnGames === 1) {
    if (match.result === "win" && !(selfWins > opponentWins)) {
      throw new Error("Resultado de vitória inconsistente");
    }
    if (match.result === "loss" && !(opponentWins > selfWins)) {
      throw new Error("Resultado de derrota inconsistente");
    }
    if (match.result === "draw" && selfWins !== opponentWins) {
      throw new Error("Empate da partida inconsistente");
    }
    return;
  }

  if (match.result === "win" && !(selfWins >= needed && selfWins > opponentWins)) {
    throw new Error("Resultado de vitória inconsistente");
  }
  if (
    match.result === "loss" &&
    !(opponentWins >= needed && opponentWins > selfWins)
  ) {
    throw new Error("Resultado de derrota inconsistente");
  }
  if (match.result === "draw") {
    throw new Error("Empate da partida precisa de um jogo empatado");
  }
}
