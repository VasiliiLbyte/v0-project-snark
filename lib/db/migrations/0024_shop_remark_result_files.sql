CREATE TYPE "public"."shop_remark_result_file_kind" AS ENUM('drawing', 'model');--> statement-breakpoint
CREATE TABLE "shop_remark_result_files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"remark_id" uuid NOT NULL,
	"kind" "shop_remark_result_file_kind" NOT NULL,
	"file_name" text NOT NULL,
	"revision" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"object_key" text NOT NULL,
	CONSTRAINT "shop_remark_result_files_kind_key" UNIQUE("remark_id","kind")
);
--> statement-breakpoint
ALTER TABLE "shop_remark_result_files" ADD CONSTRAINT "shop_remark_result_files_remark_id_shop_remarks_id_fk" FOREIGN KEY ("remark_id") REFERENCES "public"."shop_remarks"("id") ON DELETE cascade ON UPDATE no action;