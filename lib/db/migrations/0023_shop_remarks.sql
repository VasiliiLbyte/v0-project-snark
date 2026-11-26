CREATE TYPE "public"."shop_remark_category" AS ENUM('automation', 'printing', 'technology', 'metal_usage', 'stamping_tool', 'stamping_order', 'routing', 'safety', 'engineering_documents', 'fixtures', 'article_change', 'error_proofing', 'other');--> statement-breakpoint
CREATE TYPE "public"."shop_remark_status" AS ENUM('new', 'assigned', 'in_progress', 'resolved', 'rejected');--> statement-breakpoint
CREATE TABLE "shop_remark_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"remark_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"actor_id" uuid,
	"actor_name" text NOT NULL,
	"kind" text NOT NULL,
	"details" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shop_remark_events_version_key" UNIQUE("remark_id","version")
);
--> statement-breakpoint
CREATE TABLE "shop_remarks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"number" integer GENERATED ALWAYS AS IDENTITY (sequence name "shop_remarks_number_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"department_id" uuid,
	"registered_by_id" uuid,
	"registered_by_name" text NOT NULL,
	"request_id" uuid NOT NULL,
	"article" text NOT NULL,
	"launch" text,
	"reporter" text,
	"category" "shop_remark_category" NOT NULL,
	"description" text NOT NULL,
	"received_date" date NOT NULL,
	"status" "shop_remark_status" DEFAULT 'new' NOT NULL,
	"decision" text,
	"assignee_id" uuid,
	"assignee_name" text,
	"planned_date" date,
	"actual_date" date,
	"resolution" text,
	"rejection_reason" text,
	"handoff_date" date,
	"notice_number" text,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "shop_remarks_number_unique" UNIQUE("number"),
	CONSTRAINT "shop_remarks_registration_request_key" UNIQUE("department_id","registered_by_id","request_id")
);
--> statement-breakpoint
ALTER TABLE "shop_remark_events" ADD CONSTRAINT "shop_remark_events_remark_id_shop_remarks_id_fk" FOREIGN KEY ("remark_id") REFERENCES "public"."shop_remarks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_remark_events" ADD CONSTRAINT "shop_remark_events_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_remarks" ADD CONSTRAINT "shop_remarks_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_remarks" ADD CONSTRAINT "shop_remarks_registered_by_id_users_id_fk" FOREIGN KEY ("registered_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_remarks" ADD CONSTRAINT "shop_remarks_assignee_id_users_id_fk" FOREIGN KEY ("assignee_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "shop_remarks_register_idx" ON "shop_remarks" USING btree ("department_id","received_date" DESC NULLS LAST,"number" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "shop_remarks_assignee_idx" ON "shop_remarks" USING btree ("department_id","assignee_id");