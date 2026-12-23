CREATE TABLE "day_entry_overrides" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"override_date" date NOT NULL,
	"user_id" uuid NOT NULL,
	"allowed_by" uuid NOT NULL,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "day_entry_overrides_workspace_date_user_uidx" UNIQUE("workspace_id","override_date","user_id")
);
--> statement-breakpoint
CREATE TABLE "holidays" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"holiday_date" date NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "holidays_workspace_date_uidx" UNIQUE("workspace_id","holiday_date")
);
--> statement-breakpoint
ALTER TABLE "day_entry_overrides" ADD CONSTRAINT "day_entry_overrides_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "day_entry_overrides" ADD CONSTRAINT "day_entry_overrides_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "day_entry_overrides" ADD CONSTRAINT "day_entry_overrides_allowed_by_users_id_fk" FOREIGN KEY ("allowed_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "holidays" ADD CONSTRAINT "holidays_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "day_entry_overrides_workspace_date_idx" ON "day_entry_overrides" USING btree ("workspace_id","override_date");--> statement-breakpoint
CREATE INDEX "day_entry_overrides_user_date_idx" ON "day_entry_overrides" USING btree ("user_id","override_date");--> statement-breakpoint
CREATE INDEX "holidays_workspace_date_idx" ON "holidays" USING btree ("workspace_id","holiday_date");