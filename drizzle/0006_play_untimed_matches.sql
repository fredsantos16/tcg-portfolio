ALTER TABLE "play_matches" DROP CONSTRAINT "play_matches_time_limit_positive";--> statement-breakpoint
ALTER TABLE "play_matches" ADD CONSTRAINT "play_matches_time_limit_non_negative" CHECK ("time_limit_seconds" >= 0);
