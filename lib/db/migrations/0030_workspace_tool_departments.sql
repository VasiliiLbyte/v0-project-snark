CREATE TYPE "public"."workspace_tool_department_scope" AS ENUM('pilot', 'selected', 'all');--> statement-breakpoint
ALTER TABLE "workspace_tool_role_settings" ADD COLUMN "department_scope" "workspace_tool_department_scope" DEFAULT 'pilot' NOT NULL;--> statement-breakpoint
ALTER TABLE "workspace_tool_role_settings" ADD COLUMN "department_ids" uuid[] DEFAULT '{}' NOT NULL;