CREATE TABLE "interest_signups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"name" text,
	"product" text NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "interest_signups_once_key" ON "interest_signups" USING btree ("email","product");--> statement-breakpoint
ALTER TABLE "interest_signups" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "interest_signups" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
-- Written by the public form (no session, no tenant); never readable by a signed-in user.
CREATE POLICY "system" ON "interest_signups" FOR ALL USING (hynor_tenant() IS NULL) WITH CHECK (hynor_tenant() IS NULL);
