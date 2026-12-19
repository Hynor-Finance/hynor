CREATE TABLE "cash_imports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"broker" text NOT NULL,
	"filename" text NOT NULL,
	"period_start" date NOT NULL,
	"period_end" date NOT NULL,
	"line_count" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cash_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"import_id" uuid NOT NULL,
	"broker" text NOT NULL,
	"date" date NOT NULL,
	"description" text NOT NULL,
	"amount" numeric(18, 2) NOT NULL,
	"external_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dividend_confirmations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"event_id" text NOT NULL,
	"amount" numeric(18, 2) NOT NULL,
	"date" date NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dividend_confirmations_amount" CHECK ("dividend_confirmations"."amount" >= 0)
);
--> statement-breakpoint
ALTER TABLE "investor_plans" ADD COLUMN "tolerance" integer;--> statement-breakpoint
ALTER TABLE "investor_plans" ADD COLUMN "targets_confirmed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "cash_imports" ADD CONSTRAINT "cash_imports_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_lines" ADD CONSTRAINT "cash_lines_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_lines" ADD CONSTRAINT "cash_lines_import_id_cash_imports_id_fk" FOREIGN KEY ("import_id") REFERENCES "public"."cash_imports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dividend_confirmations" ADD CONSTRAINT "dividend_confirmations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cash_lines_external_key" ON "cash_lines" USING btree ("user_id","broker","external_id");--> statement-breakpoint
CREATE INDEX "cash_lines_user_date_idx" ON "cash_lines" USING btree ("user_id","date");--> statement-breakpoint
CREATE UNIQUE INDEX "dividend_confirmations_event_key" ON "dividend_confirmations" USING btree ("user_id","event_id");--> statement-breakpoint
ALTER TABLE "investor_plans" ADD CONSTRAINT "investor_plan_tolerance" CHECK ("investor_plans"."tolerance" is null or "investor_plans"."tolerance" between 1 and 50);--> statement-breakpoint
-- Metas já gravadas antes desta versão foram escolhidas pela pessoa: contam como confirmadas.
UPDATE "investor_plans" SET "targets_confirmed_at" = "updated_at" WHERE "targets" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "cash_imports" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "cash_imports" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant" ON "cash_imports" USING (hynor_tenant() IS NULL OR "user_id" = hynor_tenant()) WITH CHECK (hynor_tenant() IS NULL OR "user_id" = hynor_tenant());--> statement-breakpoint
ALTER TABLE "cash_lines" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "cash_lines" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant" ON "cash_lines" USING (hynor_tenant() IS NULL OR "user_id" = hynor_tenant()) WITH CHECK (hynor_tenant() IS NULL OR "user_id" = hynor_tenant());--> statement-breakpoint
ALTER TABLE "dividend_confirmations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "dividend_confirmations" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant" ON "dividend_confirmations" USING (hynor_tenant() IS NULL OR "user_id" = hynor_tenant()) WITH CHECK (hynor_tenant() IS NULL OR "user_id" = hynor_tenant());
