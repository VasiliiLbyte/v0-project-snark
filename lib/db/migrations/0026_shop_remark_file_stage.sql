CREATE TYPE "public"."shop_remark_file_stage" AS ENUM('registration', 'result');--> statement-breakpoint
ALTER TABLE "shop_remark_result_files" DROP CONSTRAINT "shop_remark_result_files_kind_key";--> statement-breakpoint
ALTER TABLE "shop_remark_result_files" ADD COLUMN "stage" "shop_remark_file_stage" DEFAULT 'result' NOT NULL;--> statement-breakpoint
ALTER TABLE "shop_remark_result_files" ADD CONSTRAINT "shop_remark_files_stage_kind_key" UNIQUE("remark_id","stage","kind");