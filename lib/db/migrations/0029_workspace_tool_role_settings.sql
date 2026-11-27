CREATE TABLE "workspace_tool_role_settings" (
	"tool_id" text NOT NULL,
	"role" "user_role" NOT NULL,
	"enabled" boolean NOT NULL,
	CONSTRAINT "workspace_tool_role_settings_tool_id_role_pk" PRIMARY KEY("tool_id","role")
);
