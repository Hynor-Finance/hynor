-- Row-Level Security: each account sees only its own rows (docs/12-cloud.md).
--
-- The API writes the signed-in user to `app.user_id` on every connection it
-- hands out (src/db/tenant.ts). Empty means "no user": login, the market sync
-- and the CLI, which must reach every row and serve no portfolio to anyone.
--
-- FORCE makes the policies bind the table owner too. Superusers and BYPASSRLS
-- roles still skip them; in the Cloud the API refuses to start with one.

CREATE OR REPLACE FUNCTION hynor_tenant() RETURNS uuid
  LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('app.user_id', true), '')::uuid $$;
--> statement-breakpoint
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "users" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant" ON "users" USING (hynor_tenant() IS NULL OR "id" = hynor_tenant()) WITH CHECK (hynor_tenant() IS NULL OR "id" = hynor_tenant());
--> statement-breakpoint
ALTER TABLE "sessions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "sessions" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant" ON "sessions" USING (hynor_tenant() IS NULL OR "user_id" = hynor_tenant()) WITH CHECK (hynor_tenant() IS NULL OR "user_id" = hynor_tenant());
--> statement-breakpoint
ALTER TABLE "login_challenges" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "login_challenges" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant" ON "login_challenges" USING (hynor_tenant() IS NULL OR "user_id" = hynor_tenant()) WITH CHECK (hynor_tenant() IS NULL OR "user_id" = hynor_tenant());
--> statement-breakpoint
ALTER TABLE "recovery_codes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "recovery_codes" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant" ON "recovery_codes" USING (hynor_tenant() IS NULL OR "user_id" = hynor_tenant()) WITH CHECK (hynor_tenant() IS NULL OR "user_id" = hynor_tenant());
--> statement-breakpoint
ALTER TABLE "assets" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "assets" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant" ON "assets" USING (hynor_tenant() IS NULL OR "user_id" = hynor_tenant()) WITH CHECK (hynor_tenant() IS NULL OR "user_id" = hynor_tenant());
--> statement-breakpoint
ALTER TABLE "imports" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "imports" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant" ON "imports" USING (hynor_tenant() IS NULL OR "user_id" = hynor_tenant()) WITH CHECK (hynor_tenant() IS NULL OR "user_id" = hynor_tenant());
--> statement-breakpoint
ALTER TABLE "entries" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "entries" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant" ON "entries" USING (hynor_tenant() IS NULL OR "user_id" = hynor_tenant()) WITH CHECK (hynor_tenant() IS NULL OR "user_id" = hynor_tenant());
--> statement-breakpoint
ALTER TABLE "investor_plans" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "investor_plans" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant" ON "investor_plans" USING (hynor_tenant() IS NULL OR "user_id" = hynor_tenant()) WITH CHECK (hynor_tenant() IS NULL OR "user_id" = hynor_tenant());
--> statement-breakpoint
ALTER TABLE "subscriptions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "subscriptions" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant" ON "subscriptions" USING (hynor_tenant() IS NULL OR "user_id" = hynor_tenant()) WITH CHECK (hynor_tenant() IS NULL OR "user_id" = hynor_tenant());
--> statement-breakpoint
ALTER TABLE "fixed_income_terms" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "fixed_income_terms" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant" ON "fixed_income_terms" USING (hynor_tenant() IS NULL OR EXISTS (SELECT 1 FROM "assets" WHERE "assets"."id" = "fixed_income_terms"."asset_id" AND "assets"."user_id" = hynor_tenant())) WITH CHECK (hynor_tenant() IS NULL OR EXISTS (SELECT 1 FROM "assets" WHERE "assets"."id" = "fixed_income_terms"."asset_id" AND "assets"."user_id" = hynor_tenant()));
