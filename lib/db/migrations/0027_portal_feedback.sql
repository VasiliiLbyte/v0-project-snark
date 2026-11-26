CREATE TYPE "public"."portal_feedback_file_kind" AS ENUM('screenshot', 'upload');--> statement-breakpoint
CREATE TYPE "public"."portal_feedback_kind" AS ENUM('bug', 'inconvenient', 'idea', 'question');--> statement-breakpoint
CREATE TYPE "public"."portal_feedback_status" AS ENUM('new', 'accepted', 'in_work', 'done', 'wontfix', 'duplicate');--> statement-breakpoint
CREATE TABLE "portal_feedback" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"number" integer GENERATED ALWAYS AS IDENTITY (sequence name "portal_feedback_number_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"author_id" uuid,
	"request_id" uuid NOT NULL,
	"kind" "portal_feedback_kind" NOT NULL,
	"description" text NOT NULL,
	"page_path" text NOT NULL,
	"status" "portal_feedback_status" DEFAULT 'new' NOT NULL,
	"reply" text DEFAULT '' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "portal_feedback_number_unique" UNIQUE("number"),
	CONSTRAINT "portal_feedback_author_request_key" UNIQUE("author_id","request_id")
);
--> statement-breakpoint
CREATE TABLE "portal_feedback_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"feedback_id" uuid NOT NULL,
	"actor_id" uuid,
	"version" integer NOT NULL,
	"status" "portal_feedback_status" NOT NULL,
	"reply_changed" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "portal_feedback_events_version_key" UNIQUE("feedback_id","version")
);
--> statement-breakpoint
CREATE TABLE "portal_feedback_files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"feedback_id" uuid NOT NULL,
	"kind" "portal_feedback_file_kind" NOT NULL,
	"content_type" text NOT NULL,
	"object_key" text NOT NULL,
	CONSTRAINT "portal_feedback_files_kind_key" UNIQUE("feedback_id","kind")
);
--> statement-breakpoint
ALTER TABLE "portal_feedback" ADD CONSTRAINT "portal_feedback_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portal_feedback_events" ADD CONSTRAINT "portal_feedback_events_feedback_id_portal_feedback_id_fk" FOREIGN KEY ("feedback_id") REFERENCES "public"."portal_feedback"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portal_feedback_events" ADD CONSTRAINT "portal_feedback_events_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portal_feedback_files" ADD CONSTRAINT "portal_feedback_files_feedback_id_portal_feedback_id_fk" FOREIGN KEY ("feedback_id") REFERENCES "public"."portal_feedback"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "portal_feedback_author_number_idx" ON "portal_feedback" USING btree ("author_id","number");