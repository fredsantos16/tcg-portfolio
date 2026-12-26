DROP INDEX "printings_riftbound_id_uidx";--> statement-breakpoint
CREATE INDEX "printings_riftbound_id_idx" ON "printings" USING btree ("riftbound_id");