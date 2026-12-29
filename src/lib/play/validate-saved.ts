import { z } from "zod";
import { isGameSlug } from "@/lib/games";
import { gamesNeededToWin, scoreGame } from "@/lib/play/match";
import {
  MAX_BATTLEFIELDS_PER_PLAYER,
  PLAY_FORMATS,
  PLAY_POINT_METHODS,
  PLAY_SIDES,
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
  points: z.array(pointSchema).max(200),
});

export const savedPlayMatchSchema = z.object({
  id: z.string().refine(isUuid, "id inválido"),
  game: z.string().refine(isGameSlug, "jogo inválido"),
  format: z.enum(PLAY_FORMATS),
  timeLimitSeconds: z.number().int().min(60).max(3 * 60 * 60),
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
  assertSavedMatchIntegrity(parsed);
  return parsed;
}

function assertSavedMatchIntegrity(match: SavedPlayMatch) {
  let selfWins = 0;
  let opponentWins = 0;

  match.games.forEach((game, offset) => {
    if (game.index !== offset + 1) {
      throw new Error("Índice de jogo inválido");
    }
    game.points.forEach((point, pointOffset) => {
      if (point.seq !== pointOffset + 1) {
        throw new Error("Sequência de pontos inválida");
      }
    });
    const scores = scoreGame({
      index: game.index,
      selfBattlefields: game.selfBattlefields,
      opponentBattlefields: game.opponentBattlefields,
      firstPlayer: game.firstPlayer,
      points: game.points,
      winner: game.winner,
    });
    if (scores.self !== game.selfScore || scores.opponent !== game.opponentScore) {
      throw new Error("Pontuação do jogo não coincide com o histórico");
    }
    if (game.winner === "self") {
      if (scores.self < RIFTBOUND_VICTORY_SCORE) {
        throw new Error("Jogo ganho sem chegar a 8");
      }
      selfWins += 1;
    } else if (game.winner === "opponent") {
      if (scores.opponent < RIFTBOUND_VICTORY_SCORE) {
        throw new Error("Jogo ganho sem chegar a 8");
      }
      opponentWins += 1;
    } else if (match.result !== "draw") {
      throw new Error("Jogo sem vencedor só é válido num empate");
    }
  });

  if (selfWins !== match.selfGamesWon || opponentWins !== match.opponentGamesWon) {
    throw new Error("Vitórias de jogo não coincidem");
  }

  const needed = gamesNeededToWin(match.format);
  if (match.result === "win" && !(selfWins >= needed && selfWins > opponentWins)) {
    throw new Error("Resultado de vitória inconsistente");
  }
  if (
    match.result === "loss" &&
    !(opponentWins >= needed && opponentWins > selfWins)
  ) {
    throw new Error("Resultado de derrota inconsistente");
  }
  if (match.format === "bo1" && match.games.length !== 1 && match.result !== "draw") {
    throw new Error("Best of 1 só tem um jogo");
  }
}
