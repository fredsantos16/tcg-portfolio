ALTER TABLE "printings" ADD COLUMN "art_fingerprint" text;--> statement-breakpoint
ALTER TABLE "printings" ADD COLUMN "art_fingerprint_source" text;--> statement-breakpoint
ALTER TABLE "printings" ADD COLUMN "art_fingerprint_updated_at" timestamp with time zone;