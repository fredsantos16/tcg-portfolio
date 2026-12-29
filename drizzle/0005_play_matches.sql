CREATE TYPE "public"."play_match_format" AS ENUM('bo1', 'bo3');--> statement-breakpoint
CREATE TYPE "public"."play_match_status" AS ENUM('in_progress', 'completed');--> statement-breakpoint
CREATE TYPE "public"."play_match_result" AS ENUM('win', 'loss', 'draw');--> statement-breakpoint
CREATE TYPE "public"."play_side" AS ENUM('self', 'opponent');--> statement-breakpoint
CREATE TYPE "public"."play_point_method" AS ENUM('hold', 'conquer', 'ability');--> statement-breakpoint
CREATE TABLE "play_matches" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"game" "game_slug" DEFAULT 'riftbound' NOT NULL,
	"format" "play_match_format" NOT NULL,
	"status" "play_match_status" DEFAULT 'completed' NOT NULL,
	"time_limit_seconds" integer NOT NULL,
	"self_legend" text NOT NULL,
	"opponent_legend" text NOT NULL,
	"first_player" "play_side",
	"result" "play_match_result",
	"self_games_won" integer DEFAULT 0 NOT NULL,
	"opponent_games_won" integer DEFAULT 0 NOT NULL,
	"overtime_seconds" integer DEFAULT 0 NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "play_matches_time_limit_positive" CHECK ("time_limit_seconds" > 0)
);
--> statement-breakpoint
CREATE TABLE "play_match_games" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"match_id" uuid NOT NULL,
	"game_index" integer NOT NULL,
	"self_battlefields" text[] NOT NULL,
	"opponent_battlefields" text[] NOT NULL,
	"first_player" "play_side",
	"winner" "play_side",
	"self_score" integer DEFAULT 0 NOT NULL,
	"opponent_score" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "play_match_games_index_positive" CHECK ("game_index" > 0)
);
--> statement-breakpoint
CREATE TABLE "play_match_points" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" uuid NOT NULL,
	"seq" integer NOT NULL,
	"side" "play_side" NOT NULL,
	"method" "play_point_method" NOT NULL,
	CONSTRAINT "play_match_points_seq_positive" CHECK ("seq" > 0)
);
--> statement-breakpoint
ALTER TABLE "play_matches" ADD CONSTRAINT "play_matches_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "play_match_games" ADD CONSTRAINT "play_match_games_match_id_play_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."play_matches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "play_match_points" ADD CONSTRAINT "play_match_points_game_id_play_match_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."play_match_games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "play_matches_user_id_idx" ON "play_matches" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "play_matches_user_ended_idx" ON "play_matches" USING btree ("user_id","ended_at");--> statement-breakpoint
CREATE UNIQUE INDEX "play_match_games_match_index_uidx" ON "play_match_games" USING btree ("match_id","game_index");--> statement-breakpoint
CREATE INDEX "play_match_games_match_id_idx" ON "play_match_games" USING btree ("match_id");--> statement-breakpoint
CREATE UNIQUE INDEX "play_match_points_game_seq_uidx" ON "play_match_points" USING btree ("game_id","seq");--> statement-breakpoint
CREATE INDEX "play_match_points_game_id_idx" ON "play_match_points" USING btree ("game_id");
