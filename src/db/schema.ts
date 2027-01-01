import { sql } from "drizzle-orm";
import {
  check,
  date,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const gameSlug = pgEnum("game_slug", ["riftbound"]);

export const friendshipStatus = pgEnum("friendship_status", [
  "pending",
  "accepted",
  "blocked",
]);

export const cardFinish = pgEnum("card_finish", ["normal", "foil"]);

export const collectionHoldingEventKind = pgEnum("collection_holding_event_kind", [
  "baseline",
  "add",
  "remove",
]);

export const scanSessionStatus = pgEnum("scan_session_status", [
  "draft",
  "recognizing",
  "confirming",
  "completed",
  "cancelled",
]);

export const scanCandidateStatus = pgEnum("scan_candidate_status", [
  "pending",
  "confirmed",
  "skipped",
]);

export const playMatchFormat = pgEnum("play_match_format", ["bo1", "bo3"]);

export const playMatchStatus = pgEnum("play_match_status", [
  "in_progress",
  "completed",
]);

export const playMatchResult = pgEnum("play_match_result", [
  "win",
  "loss",
  "draw",
]);

export const playSide = pgEnum("play_side", ["self", "opponent"]);

export const playPointMethod = pgEnum("play_point_method", [
  "hold",
  "conquer",
  "ability",
]);

export const printings = pgTable(
  "printings",
  {
    id: uuid("id").primaryKey(),
    game: gameSlug("game").notNull().default("riftbound"),
    riftboundId: text("riftbound_id").notNull(),
    oracleId: uuid("oracle_id"),
    name: text("name").notNull(),
    cleanName: text("clean_name").notNull(),
    setCode: text("set_code").notNull(),
    setName: text("set_name").notNull(),
    collectorNumber: integer("collector_number"),
    rarity: text("rarity"),
    cardType: text("card_type"),
    imgUrl: text("img_url"),
    cardmarketId: text("cardmarket_id"),
    cardmarketUrl: text("cardmarket_url"),
    searchText: text("search_text").notNull(),
    /** Acabamentos que existem no produto (fonte: RiftHunt `finishes` no bulk/cards). */
    catalogFinishes: cardFinish("catalog_finishes").array(),
    /** Assinatura visual da arte (`src/lib/scan/art-fingerprint.ts`), calculada da `imgUrl`. */
    artFingerprint: text("art_fingerprint"),
    /** `imgUrl` de onde saiu a assinatura (ou a última tentativa falhada). */
    artFingerprintSource: text("art_fingerprint_source"),
    artFingerprintUpdatedAt: timestamp("art_fingerprint_updated_at", {
      withTimezone: true,
    }),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    // Não é único: variantes como «(Metal)» reutilizam o id de coleção da carta normal.
    index("printings_riftbound_id_idx").on(table.riftboundId),
    index("printings_search_text_idx").on(table.searchText),
    index("printings_set_code_idx").on(table.setCode),
  ],
);

export const priceSnapshots = pgTable(
  "price_snapshots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    printingId: uuid("printing_id")
      .notNull()
      .references(() => printings.id, { onDelete: "cascade" }),
    finish: cardFinish("finish").notNull().default("normal"),
    eurLow: numeric("eur_low", { precision: 12, scale: 4 }),
    eurTrend: numeric("eur_trend", { precision: 12, scale: 4 }),
    snapshotDate: date("snapshot_date").notNull(),
    source: text("source").notNull().default("rifthunt_cardmarket"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("price_snapshots_printing_finish_date_uidx").on(
      table.printingId,
      table.finish,
      table.snapshotDate,
    ),
    index("price_snapshots_snapshot_date_idx").on(table.snapshotDate),
  ],
);

export const profiles = pgTable(
  "profiles",
  {
    id: uuid("id").primaryKey(),
    displayName: text("display_name"),
    friendCode: text("friend_code").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [uniqueIndex("profiles_friend_code_uidx").on(table.friendCode)],
);

export const invites = pgTable(
  "invites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull(),
    note: text("note"),
    createdBy: uuid("created_by").references(() => profiles.id, {
      onDelete: "set null",
    }),
    maxUses: integer("max_uses").notNull().default(1),
    usesCount: integer("uses_count").notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [uniqueIndex("invites_code_uidx").on(table.code)],
);

export const friendships = pgTable(
  "friendships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    friendId: uuid("friend_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    status: friendshipStatus("status").notNull().default("accepted"),
    /** Alcunha privada: só o `userId` desta linha a vê. */
    nickname: text("nickname"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("friendships_pair_uidx").on(table.userId, table.friendId),
    index("friendships_user_id_idx").on(table.userId),
    check(
      "friendships_nickname_length",
      sql`${table.nickname} IS NULL OR (char_length(btrim(${table.nickname})) >= 1 AND char_length(${table.nickname}) <= 40)`,
    ),
  ],
);

export const collectionEntries = pgTable(
  "collection_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    printingId: uuid("printing_id")
      .notNull()
      .references(() => printings.id, { onDelete: "restrict" }),
    finish: cardFinish("finish").notNull().default("normal"),
    quantity: integer("quantity").notNull().default(1),
    condition: text("condition"),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("collection_user_printing_finish_uidx").on(
      table.userId,
      table.printingId,
      table.finish,
    ),
    index("collection_user_id_idx").on(table.userId),
  ],
);

/** Marca que as cópias já existentes receberam um preço de entrada de referência. */
export const collectionCostBasis = pgTable("collection_cost_basis", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => profiles.id, { onDelete: "cascade" }),
  baselinedAt: timestamp("baselined_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * Cada entrada ou saída de cópias. O preço trend fica gravado no momento
 * da entrada; a saída consome as cópias mais antigas (FIFO).
 */
export const collectionHoldingEvents = pgTable(
  "collection_holding_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    printingId: uuid("printing_id")
      .notNull()
      .references(() => printings.id, { onDelete: "restrict" }),
    finish: cardFinish("finish").notNull().default("normal"),
    kind: collectionHoldingEventKind("kind").notNull(),
    quantity: integer("quantity").notNull(),
    eurTrend: numeric("eur_trend", { precision: 12, scale: 4 }),
    occurredAt: timestamp("occurred_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("collection_holding_events_user_id_idx").on(table.userId),
    index("collection_holding_events_user_occurred_idx").on(
      table.userId,
      table.occurredAt,
    ),
  ],
);

export const userPortfolioSnapshots = pgTable(
  "user_portfolio_snapshots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    totalEurLow: numeric("total_eur_low", { precision: 14, scale: 2 })
      .notNull()
      .default("0"),
    totalEurTrend: numeric("total_eur_trend", { precision: 14, scale: 2 })
      .notNull()
      .default("0"),
    snapshotDate: date("snapshot_date").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("user_portfolio_user_date_uidx").on(
      table.userId,
      table.snapshotDate,
    ),
    index("user_portfolio_user_id_idx").on(table.userId),
  ],
);

export const scanSessions = pgTable("scan_sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => profiles.id, { onDelete: "cascade" }),
  status: scanSessionStatus("status").notNull().default("draft"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
});

export const playMatches = pgTable(
  "play_matches",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    game: gameSlug("game").notNull().default("riftbound"),
    format: playMatchFormat("format").notNull(),
    status: playMatchStatus("status").notNull().default("completed"),
    timeLimitSeconds: integer("time_limit_seconds").notNull(),
    selfLegend: text("self_legend").notNull(),
    opponentLegend: text("opponent_legend").notNull(),
    firstPlayer: playSide("first_player"),
    result: playMatchResult("result"),
    selfGamesWon: integer("self_games_won").notNull().default(0),
    opponentGamesWon: integer("opponent_games_won").notNull().default(0),
    overtimeSeconds: integer("overtime_seconds").notNull().default(0),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "play_matches_time_limit_non_negative",
      sql`${table.timeLimitSeconds} >= 0`,
    ),
    index("play_matches_user_id_idx").on(table.userId),
    index("play_matches_user_ended_idx").on(table.userId, table.endedAt),
  ],
);

export const playMatchGames = pgTable(
  "play_match_games",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    matchId: uuid("match_id")
      .notNull()
      .references(() => playMatches.id, { onDelete: "cascade" }),
    gameIndex: integer("game_index").notNull(),
    selfBattlefields: text("self_battlefields").array().notNull(),
    opponentBattlefields: text("opponent_battlefields").array().notNull(),
    firstPlayer: playSide("first_player"),
    winner: playSide("winner"),
    selfScore: integer("self_score").notNull().default(0),
    opponentScore: integer("opponent_score").notNull().default(0),
    endReason: text("end_reason"),
  },
  (table) => [
    uniqueIndex("play_match_games_match_index_uidx").on(
      table.matchId,
      table.gameIndex,
    ),
    index("play_match_games_match_id_idx").on(table.matchId),
    check(
      "play_match_games_end_reason_check",
      sql`${table.endReason} IS NULL OR ${table.endReason} IN ('victory_score', 'time', 'agreed_draw', 'concede')`,
    ),
  ],
);

export const playMatchPoints = pgTable(
  "play_match_points",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gameId: uuid("game_id")
      .notNull()
      .references(() => playMatchGames.id, { onDelete: "cascade" }),
    seq: integer("seq").notNull(),
    side: playSide("side").notNull(),
    method: playPointMethod("method").notNull(),
  },
  (table) => [
    uniqueIndex("play_match_points_game_seq_uidx").on(table.gameId, table.seq),
    index("play_match_points_game_id_idx").on(table.gameId),
  ],
);

/**
 * Wishlist combinada: cartas em falta guardadas a partir de
 * Verificar decklist, ou adicionadas pela pesquisa. A identidade é o
 * oracleId, ou o nome canónico.
 */
export const wishlistItems = pgTable(
  "wishlist_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    identityKey: text("identity_key").notNull(),
    oracleId: text("oracle_id"),
    nameKey: text("name_key").notNull(),
    name: text("name").notNull(),
    quantity: integer("quantity").notNull().default(1),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("wishlist_user_identity_uidx").on(table.userId, table.identityKey),
    index("wishlist_user_id_idx").on(table.userId),
    check(
      "wishlist_quantity_range",
      sql`${table.quantity} >= 1 AND ${table.quantity} <= 999`,
    ),
  ],
);

export const scanCandidates = pgTable("scan_candidates", {
  id: uuid("id").primaryKey().defaultRandom(),
  sessionId: uuid("session_id")
    .notNull()
    .references(() => scanSessions.id, { onDelete: "cascade" }),
  status: scanCandidateStatus("status").notNull().default("pending"),
  imageDataUrl: text("image_data_url"),
  suggestedPrintingId: uuid("suggested_printing_id").references(
    () => printings.id,
    { onDelete: "set null" },
  ),
  suggestedName: text("suggested_name"),
  recognitionSource: text("recognition_source"),
  confirmedPrintingId: uuid("confirmed_printing_id").references(
    () => printings.id,
    { onDelete: "set null" },
  ),
  finish: cardFinish("finish").notNull().default("normal"),
  quantity: integer("quantity").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});