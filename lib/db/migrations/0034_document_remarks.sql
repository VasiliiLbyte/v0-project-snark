CREATE TABLE "document_remarks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"document" text NOT NULL,
	"edition" text NOT NULL,
	"page" integer,
	"point" jsonb,
	"kind" text NOT NULL,
	"message" text NOT NULL,
	"author_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "document_reviewers" (
	"document" text NOT NULL,
	"user_id" uuid NOT NULL,
	CONSTRAINT "document_reviewers_document_user_id_pk" PRIMARY KEY("document","user_id")
);
--> statement-breakpoint
ALTER TABLE "document_remarks" ADD CONSTRAINT "document_remarks_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_reviewers" ADD CONSTRAINT "document_reviewers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "document_remarks_edition_idx" ON "document_remarks" USING btree ("document","edition","created_at");--> statement-breakpoint
CREATE INDEX "document_remarks_author_idx" ON "document_remarks" USING btree ("author_id");