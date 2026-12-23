CREATE TYPE "public"."card_finish" AS ENUM('normal', 'foil');--> statement-breakpoint
CREATE TYPE "public"."friendship_status" AS ENUM('pending', 'accepted', 'blocked');--> statement-breakpoint
CREATE TYPE "public"."game_slug" AS ENUM('riftbound');--> statement-breakpoint
CREATE TYPE "public"."scan_candidate_status" AS ENUM('pending', 'confirmed', 'skipped');--> statement-breakpoint
CREATE TYPE "public"."scan_session_status" AS ENUM('draft', 'recognizing', 'confirming', 'completed', 'cancelled');--> statement-breakpoint
CREATE TABLE "collection_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"printing_id" uuid NOT NULL,
	"finish" "card_finish" DEFAULT 'normal' NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"condition" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "friendships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"friend_id" uuid NOT NULL,
	"status" "friendship_status" DEFAULT 'accepted' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "invites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"note" text,
	"created_by" uuid,
	"max_uses" integer DEFAULT 1 NOT NULL,
	"uses_count" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "price_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"printing_id" uuid NOT NULL,
	"finish" "card_finish" DEFAULT 'normal' NOT NULL,
	"eur_low" numeric(12, 4),
	"eur_trend" numeric(12, 4),
	"snapshot_date" date NOT NULL,
	"source" text DEFAULT 'rifthunt_cardmarket' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "printings" (
	"id" uuid PRIMARY KEY NOT NULL,
	"game" "game_slug" DEFAULT 'riftbound' NOT NULL,
	"riftbound_id" text NOT NULL,
	"oracle_id" uuid,
	"name" text NOT NULL,
	"clean_name" text NOT NULL,
	"set_code" text NOT NULL,
	"set_name" text NOT NULL,
	"collector_number" integer,
	"rarity" text,
	"card_type" text,
	"img_url" text,
	"cardmarket_id" text,
	"cardmarket_url" text,
	"search_text" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "profiles" (
	"id" uuid PRIMARY KEY NOT NULL,
	"display_name" text,
	"friend_code" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scan_candidates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"status" "scan_candidate_status" DEFAULT 'pending' NOT NULL,
	"image_data_url" text,
	"suggested_printing_id" uuid,
	"suggested_name" text,
	"recognition_source" text,
	"confirmed_printing_id" uuid,
	"finish" "card_finish" DEFAULT 'normal' NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scan_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"status" "scan_session_status" DEFAULT 'draft' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "user_portfolio_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"total_eur_low" numeric(14, 2) DEFAULT '0' NOT NULL,
	"total_eur_trend" numeric(14, 2) DEFAULT '0' NOT NULL,
	"snapshot_date" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "collection_entries" ADD CONSTRAINT "collection_entries_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_entries" ADD CONSTRAINT "collection_entries_printing_id_printings_id_fk" FOREIGN KEY ("printing_id") REFERENCES "public"."printings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "friendships" ADD CONSTRAINT "friendships_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "friendships" ADD CONSTRAINT "friendships_friend_id_profiles_id_fk" FOREIGN KEY ("friend_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invites" ADD CONSTRAINT "invites_created_by_profiles_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "price_snapshots" ADD CONSTRAINT "price_snapshots_printing_id_printings_id_fk" FOREIGN KEY ("printing_id") REFERENCES "public"."printings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scan_candidates" ADD CONSTRAINT "scan_candidates_session_id_scan_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."scan_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scan_candidates" ADD CONSTRAINT "scan_candidates_suggested_printing_id_printings_id_fk" FOREIGN KEY ("suggested_printing_id") REFERENCES "public"."printings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scan_candidates" ADD CONSTRAINT "scan_candidates_confirmed_printing_id_printings_id_fk" FOREIGN KEY ("confirmed_printing_id") REFERENCES "public"."printings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scan_sessions" ADD CONSTRAINT "scan_sessions_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_portfolio_snapshots" ADD CONSTRAINT "user_portfolio_snapshots_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "collection_user_printing_finish_uidx" ON "collection_entries" USING btree ("user_id","printing_id","finish");--> statement-breakpoint
CREATE INDEX "collection_user_id_idx" ON "collection_entries" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "friendships_pair_uidx" ON "friendships" USING btree ("user_id","friend_id");--> statement-breakpoint
CREATE INDEX "friendships_user_id_idx" ON "friendships" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "invites_code_uidx" ON "invites" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "price_snapshots_printing_finish_date_uidx" ON "price_snapshots" USING btree ("printing_id","finish","snapshot_date");--> statement-breakpoint
CREATE INDEX "price_snapshots_snapshot_date_idx" ON "price_snapshots" USING btree ("snapshot_date");--> statement-breakpoint
CREATE UNIQUE INDEX "printings_riftbound_id_uidx" ON "printings" USING btree ("riftbound_id");--> statement-breakpoint
CREATE INDEX "printings_search_text_idx" ON "printings" USING btree ("search_text");--> statement-breakpoint
CREATE INDEX "printings_set_code_idx" ON "printings" USING btree ("set_code");--> statement-breakpoint
CREATE UNIQUE INDEX "profiles_friend_code_uidx" ON "profiles" USING btree ("friend_code");--> statement-breakpoint
CREATE UNIQUE INDEX "user_portfolio_user_date_uidx" ON "user_portfolio_snapshots" USING btree ("user_id","snapshot_date");--> statement-breakpoint
CREATE INDEX "user_portfolio_user_id_idx" ON "user_portfolio_snapshots" USING btree ("user_id");