CREATE TABLE "product_links" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"enabled_at" timestamp with time zone DEFAULT now() NOT NULL,
	"disabled_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "product_links" ADD CONSTRAINT "product_links_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_links" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "product_links" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant" ON "product_links" USING (hynor_tenant() IS NULL OR "user_id" = hynor_tenant()) WITH CHECK (hynor_tenant() IS NULL OR "user_id" = hynor_tenant());
