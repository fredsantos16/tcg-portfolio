import type { GameSlug } from "@/lib/games";

export const PLAY_SIDES = ["self", "opponent"] as const;
export type PlaySide = (typeof PLAY_SIDES)[number];

export const PLAY_FORMATS = ["bo1", "bo3"] as const;
export type PlayFormat = (typeof PLAY_FORMATS)[number];
export const DEFAULT_PLAY_FORMAT: PlayFormat = "bo3";

export const PLAY_POINT_METHODS = ["hold", "conquer", "ability"] as const;
export type PlayPointMethod = (typeof PLAY_POINT_METHODS)[number];

export const PLAY_MATCH_STATUSES = ["in_progress", "completed"] as const;
export type PlayMatchStatus = (typeof PLAY_MATCH_STATUSES)[number];

export const PLAY_MATCH_RESULTS = ["win", "loss", "draw"] as const;
export type PlayMatchResult = (typeof PLAY_MATCH_RESULTS)[number];

export const RIFTBOUND_VICTORY_SCORE = 8;
export const RIFTBOUND_FINAL_POINT_SCORE = 7;
export const RIFTBOUND_TIME_WIN_LEAD = 2;
export const DEFAULT_TIME_LIMIT_SECONDS = 60 * 60;
/** 0 desliga o relógio. Com relógio, o mínimo continua a ser 5 minutos. */
export const NO_TIME_LIMIT_SECONDS = 0;
export const MIN_TIME_LIMIT_SECONDS = 5 * 60;
export const MAX_TIME_LIMIT_SECONDS = 3 * 60 * 60;
export const MAX_BATTLEFIELDS_PER_PLAYER = 3;
export const REQUIRED_BATTLEFIELDS_PER_PLAYER = 1;

export type PlayPointEvent = {
  seq: number;
  side: PlaySide;
  method: PlayPointMethod;
};

export const PLAY_GAME_END_REASONS = [
  "victory_score",
  "time",
  "agreed_draw",
  "concede",
] as const;
export type PlayGameEndReason = (typeof PLAY_GAME_END_REASONS)[number];

export type PlayGameState = {
  index: number;
  selfBattlefields: string[];
  opponentBattlefields: string[];
  firstPlayer: PlaySide | null;
  points: PlayPointEvent[];
  winner: PlaySide | null;
  drawn: boolean;
  endReason: PlayGameEndReason | null;
  pendingConquer: PlaySide | null;
};

export type PlayMatchPhase = "playing" | "between_games" | "finished";

export type PlayMatchState = {
  id: string;
  game: GameSlug;
  format: PlayFormat;
  timeLimitSeconds: number;
  startedAt: number;
  selfLegend: string;
  opponentLegend: string;
  games: PlayGameState[];
  phase: PlayMatchPhase;
  result: PlayMatchResult | null;
  endedAt: number | null;
  drawRequestedBy: PlaySide | null;
};

export type PlayMatchSetup = {
  game: GameSlug;
  format: PlayFormat;
  timeLimitSeconds: number;
  selfLegend: string;
  opponentLegend: string;
  selfBattlefields: string[];
  opponentBattlefields: string[];
  firstPlayer: PlaySide | null;
};

export type SavedPlayMatch = {
  id: string;
  game: GameSlug;
  format: PlayFormat;
  timeLimitSeconds: number;
  selfLegend: string;
  opponentLegend: string;
  firstPlayer: PlaySide | null;
  result: PlayMatchResult;
  selfGamesWon: number;
  opponentGamesWon: number;
  startedAt: string;
  endedAt: string;
  overtimeSeconds: number;
  games: Array<{
    index: number;
    selfBattlefields: string[];
    opponentBattlefields: string[];
    firstPlayer: PlaySide | null;
    winner: PlaySide | null;
    selfScore: number;
    opponentScore: number;
    endReason: PlayGameEndReason | null;
    points: PlayPointEvent[];
  }>;
};

export type PlayCatalog = {
  legends: string[];
  battlefields: string[];
};
