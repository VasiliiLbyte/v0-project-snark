ALTER TYPE "public"."shop_remark_category" ADD VALUE 'cost_reduction';--> statement-breakpoint
ALTER TYPE "public"."shop_remark_category" ADD VALUE 'manufacturability';--> statement-breakpoint
ALTER TYPE "public"."shop_remark_category" ADD VALUE 'engineering_documents_update';--> statement-breakpoint
ALTER TYPE "public"."shop_remark_category" ADD VALUE 'engineering_documents_development';--> statement-breakpoint
ALTER TABLE "shop_remarks" ADD COLUMN "assignee_department_id" uuid;--> statement-breakpoint
ALTER TABLE "shop_remarks" ADD COLUMN "assignee_department_name" text;--> statement-breakpoint
ALTER TABLE "shop_remarks" ADD CONSTRAINT "shop_remarks_assignee_department_id_departments_id_fk" FOREIGN KEY ("assignee_department_id") REFERENCES "public"."departments"("id") ON DELETE set null ON UPDATE no action;