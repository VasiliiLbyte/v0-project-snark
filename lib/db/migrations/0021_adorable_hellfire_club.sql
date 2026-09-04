ALTER TABLE "tasks" ADD COLUMN "board_order" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX "tasks_status_board_order_idx" ON "tasks" USING btree ("status","board_order");