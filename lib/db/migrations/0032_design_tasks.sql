CREATE TYPE "public"."design_task_status" AS ENUM('assigned', 'in_progress', 'in_review', 'rework', 'completed');--> statement-breakpoint
CREATE TABLE "design_task_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sequence" integer GENERATED ALWAYS AS IDENTITY (sequence name "design_task_events_sequence_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"task_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"actor_id" uuid,
	"actor_name" text NOT NULL,
	"text" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "design_task_events_request_key" UNIQUE("task_id","request_id")
);
--> statement-breakpoint
CREATE TABLE "design_task_files" (
	"id" uuid PRIMARY KEY NOT NULL,
	"event_id" uuid NOT NULL,
	"name" text NOT NULL,
	"size" integer NOT NULL,
	"object_key" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "design_task_queues" (
	"assignee_id" uuid PRIMARY KEY NOT NULL,
	"version" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "design_task_settings" (
	"id" text PRIMARY KEY NOT NULL,
	"author_ids" uuid[] NOT NULL,
	"department_ids" uuid[] NOT NULL
);
--> statement-breakpoint
CREATE TABLE "design_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"number" integer GENERATED ALWAYS AS IDENTITY (sequence name "design_tasks_number_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"request_id" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"due_date" date,
	"author_id" uuid,
	"author_name" text NOT NULL,
	"assignee_id" uuid,
	"assignee_name" text NOT NULL,
	"status" "design_task_status" DEFAULT 'assigned' NOT NULL,
	"queue_position" integer,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "design_tasks_number_unique" UNIQUE("number"),
	CONSTRAINT "design_tasks_author_request_key" UNIQUE("author_id","request_id")
);
--> statement-breakpoint
ALTER TABLE "design_task_events" ADD CONSTRAINT "design_task_events_task_id_design_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."design_tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "design_task_events" ADD CONSTRAINT "design_task_events_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "design_task_files" ADD CONSTRAINT "design_task_files_event_id_design_task_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."design_task_events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "design_task_queues" ADD CONSTRAINT "design_task_queues_assignee_id_users_id_fk" FOREIGN KEY ("assignee_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "design_tasks" ADD CONSTRAINT "design_tasks_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "design_tasks" ADD CONSTRAINT "design_tasks_assignee_id_users_id_fk" FOREIGN KEY ("assignee_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "design_task_events_task_sequence_idx" ON "design_task_events" USING btree ("task_id","sequence");--> statement-breakpoint
CREATE INDEX "design_task_files_event_idx" ON "design_task_files" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "design_tasks_assignee_position_idx" ON "design_tasks" USING btree ("assignee_id","queue_position");--> statement-breakpoint
CREATE INDEX "design_tasks_status_updated_idx" ON "design_tasks" USING btree ("status","updated_at","number");