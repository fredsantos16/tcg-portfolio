ALTER TABLE "friendships" ADD COLUMN "nickname" text;--> statement-breakpoint
ALTER TABLE "friendships" ADD CONSTRAINT "friendships_nickname_length" CHECK ("nickname" IS NULL OR (char_length(btrim("nickname")) >= 1 AND char_length("nickname") <= 40));
