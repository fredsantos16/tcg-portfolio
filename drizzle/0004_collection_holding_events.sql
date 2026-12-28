CREATE TYPE "public"."collection_holding_event_kind" AS ENUM('baseline', 'add', 'remove');--> statement-breakpoint
CREATE TABLE "collection_cost_basis" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"baselined_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "collection_holding_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"printing_id" uuid NOT NULL,
	"finish" "card_finish" DEFAULT 'normal' NOT NULL,
	"kind" "collection_holding_event_kind" NOT NULL,
	"quantity" integer NOT NULL,
	"eur_trend" numeric(12, 4),
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "collection_holding_events_quantity_positive" CHECK ("quantity" > 0)
);
--> statement-breakpoint
ALTER TABLE "collection_cost_basis" ADD CONSTRAINT "collection_cost_basis_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_holding_events" ADD CONSTRAINT "collection_holding_events_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_holding_events" ADD CONSTRAINT "collection_holding_events_printing_id_printings_id_fk" FOREIGN KEY ("printing_id") REFERENCES "public"."printings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "collection_holding_events_user_id_idx" ON "collection_holding_events" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "collection_holding_events_user_occurred_idx" ON "collection_holding_events" USING btree ("user_id","occurred_at");
