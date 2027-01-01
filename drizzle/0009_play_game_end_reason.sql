ALTER TABLE "play_match_games" ADD COLUMN "end_reason" text;--> statement-breakpoint
ALTER TABLE "play_match_games" ADD CONSTRAINT "play_match_games_end_reason_check" CHECK ("end_reason" IS NULL OR "end_reason" IN ('victory_score', 'time', 'agreed_draw', 'concede'));
