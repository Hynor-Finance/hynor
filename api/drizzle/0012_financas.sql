-- Hynor Finanças dentro da plataforma: tabelas no schema `financas`.
CREATE SCHEMA IF NOT EXISTS "financas";--> statement-breakpoint
CREATE TABLE "financas"."accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"institution" text,
	"holder" text,
	"opening_balance" numeric(18, 2) DEFAULT '0' NOT NULL,
	"opening_date" date NOT NULL,
	"source" text DEFAULT 'manual' NOT NULL,
	"blocked" numeric(18, 2) DEFAULT '0' NOT NULL,
	"overdraft_limit" numeric(18, 2) DEFAULT '0' NOT NULL,
	"in_budget" boolean DEFAULT true NOT NULL,
	"in_projection" boolean DEFAULT true NOT NULL,
	"in_net_worth" boolean DEFAULT true NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "financas"."budgets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"category_id" uuid,
	"amount" numeric(18, 2) NOT NULL,
	"rollover" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "budgets_amount_positive" CHECK ("financas"."budgets"."amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "financas"."cards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"institution" text,
	"limit_amount" numeric(18, 2) DEFAULT '0' NOT NULL,
	"closing_day" integer NOT NULL,
	"due_day" integer NOT NULL,
	"pay_account_id" uuid,
	"parent_id" uuid,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "financas"."categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"parent_id" uuid,
	"essential" boolean DEFAULT false NOT NULL,
	"fixed" boolean DEFAULT false NOT NULL,
	"passive" boolean DEFAULT false NOT NULL,
	"color" integer DEFAULT 0 NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "financas"."debts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"creditor" text NOT NULL,
	"kind" text NOT NULL,
	"balance" numeric(18, 2) NOT NULL,
	"balance_date" date NOT NULL,
	"monthly_rate" numeric(9, 4),
	"cet" numeric(9, 4),
	"installment" numeric(18, 2) NOT NULL,
	"installments_total" integer NOT NULL,
	"installments_paid" integer DEFAULT 0 NOT NULL,
	"due_day" integer NOT NULL,
	"account_id" uuid,
	"closed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "financas"."imports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"account_id" uuid,
	"file_name" text NOT NULL,
	"format" text NOT NULL,
	"rows" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "financas"."finance_settings" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"protected_minimum" numeric(18, 2) DEFAULT '0' NOT NULL,
	"cost_window" integer DEFAULT 3 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "financas"."goal_contributions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"goal_id" uuid NOT NULL,
	"date" date NOT NULL,
	"amount" numeric(18, 2) NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "financas"."goals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text DEFAULT 'goal' NOT NULL,
	"name" text NOT NULL,
	"target" numeric(18, 2),
	"target_date" date,
	"months" integer,
	"priority" integer DEFAULT 2 NOT NULL,
	"monthly_contribution" numeric(18, 2),
	"paused_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "financas"."recurrences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"description" text NOT NULL,
	"amount" numeric(18, 2) NOT NULL,
	"estimated" boolean DEFAULT false NOT NULL,
	"category_id" uuid,
	"account_id" uuid,
	"card_id" uuid,
	"method" text,
	"frequency" text DEFAULT 'monthly' NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date,
	"subscription" boolean DEFAULT false NOT NULL,
	"auto_debit" boolean DEFAULT false NOT NULL,
	"remind_days" integer,
	"canceled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "financas"."rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"pattern" text NOT NULL,
	"category_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "financas"."transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"description" text NOT NULL,
	"amount" numeric(18, 2) NOT NULL,
	"negative" boolean DEFAULT false NOT NULL,
	"account_id" uuid,
	"to_account_id" uuid,
	"card_id" uuid,
	"invoice_month" date,
	"category_id" uuid,
	"payee" text,
	"method" text,
	"date" date NOT NULL,
	"due_date" date,
	"status" text DEFAULT 'paid' NOT NULL,
	"settled_on" date,
	"notes" text,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"source" text DEFAULT 'manual' NOT NULL,
	"external_id" text,
	"import_id" uuid,
	"purchase_id" uuid,
	"installment" integer,
	"installments" integer,
	"recurrence_id" uuid,
	"occurrence" date,
	"debt_id" uuid,
	"principal" numeric(18, 2),
	"goal_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transactions_amount_positive" CHECK ("financas"."transactions"."amount" > 0)
);
--> statement-breakpoint
ALTER TABLE "financas"."accounts" ADD CONSTRAINT "accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financas"."budgets" ADD CONSTRAINT "budgets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financas"."budgets" ADD CONSTRAINT "budgets_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "financas"."categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financas"."cards" ADD CONSTRAINT "cards_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financas"."cards" ADD CONSTRAINT "cards_pay_account_id_accounts_id_fk" FOREIGN KEY ("pay_account_id") REFERENCES "financas"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financas"."categories" ADD CONSTRAINT "categories_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financas"."debts" ADD CONSTRAINT "debts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financas"."debts" ADD CONSTRAINT "debts_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "financas"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financas"."imports" ADD CONSTRAINT "imports_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financas"."imports" ADD CONSTRAINT "imports_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "financas"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financas"."finance_settings" ADD CONSTRAINT "finance_settings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financas"."goal_contributions" ADD CONSTRAINT "goal_contributions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financas"."goal_contributions" ADD CONSTRAINT "goal_contributions_goal_id_goals_id_fk" FOREIGN KEY ("goal_id") REFERENCES "financas"."goals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financas"."goals" ADD CONSTRAINT "goals_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financas"."recurrences" ADD CONSTRAINT "recurrences_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financas"."recurrences" ADD CONSTRAINT "recurrences_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "financas"."categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financas"."recurrences" ADD CONSTRAINT "recurrences_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "financas"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financas"."recurrences" ADD CONSTRAINT "recurrences_card_id_cards_id_fk" FOREIGN KEY ("card_id") REFERENCES "financas"."cards"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financas"."rules" ADD CONSTRAINT "rules_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financas"."rules" ADD CONSTRAINT "rules_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "financas"."categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financas"."transactions" ADD CONSTRAINT "transactions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financas"."transactions" ADD CONSTRAINT "transactions_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "financas"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financas"."transactions" ADD CONSTRAINT "transactions_to_account_id_accounts_id_fk" FOREIGN KEY ("to_account_id") REFERENCES "financas"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financas"."transactions" ADD CONSTRAINT "transactions_card_id_cards_id_fk" FOREIGN KEY ("card_id") REFERENCES "financas"."cards"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financas"."transactions" ADD CONSTRAINT "transactions_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "financas"."categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financas"."transactions" ADD CONSTRAINT "transactions_import_id_imports_id_fk" FOREIGN KEY ("import_id") REFERENCES "financas"."imports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financas"."transactions" ADD CONSTRAINT "transactions_recurrence_id_recurrences_id_fk" FOREIGN KEY ("recurrence_id") REFERENCES "financas"."recurrences"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financas"."transactions" ADD CONSTRAINT "transactions_debt_id_debts_id_fk" FOREIGN KEY ("debt_id") REFERENCES "financas"."debts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "budgets_user_category_key" ON "financas"."budgets" USING btree ("user_id","category_id");--> statement-breakpoint
CREATE INDEX "categories_user_idx" ON "financas"."categories" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "transactions_user_date_idx" ON "financas"."transactions" USING btree ("user_id","date");--> statement-breakpoint
CREATE INDEX "transactions_account_idx" ON "financas"."transactions" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "transactions_card_invoice_idx" ON "financas"."transactions" USING btree ("card_id","invoice_month");--> statement-breakpoint
CREATE UNIQUE INDEX "transactions_external_key" ON "financas"."transactions" USING btree ("user_id","account_id","external_id") WHERE "financas"."transactions"."external_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "transactions_occurrence_key" ON "financas"."transactions" USING btree ("recurrence_id","occurrence") WHERE "financas"."transactions"."recurrence_id" is not null;--> statement-breakpoint
-- Row-Level Security, igual ao resto da plataforma (0010_tenant_rls): cada conta só vê as próprias linhas.
ALTER TABLE "financas"."accounts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "financas"."accounts" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant" ON "financas"."accounts" USING (hynor_tenant() IS NULL OR "user_id" = hynor_tenant()) WITH CHECK (hynor_tenant() IS NULL OR "user_id" = hynor_tenant());--> statement-breakpoint
ALTER TABLE "financas"."budgets" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "financas"."budgets" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant" ON "financas"."budgets" USING (hynor_tenant() IS NULL OR "user_id" = hynor_tenant()) WITH CHECK (hynor_tenant() IS NULL OR "user_id" = hynor_tenant());--> statement-breakpoint
ALTER TABLE "financas"."cards" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "financas"."cards" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant" ON "financas"."cards" USING (hynor_tenant() IS NULL OR "user_id" = hynor_tenant()) WITH CHECK (hynor_tenant() IS NULL OR "user_id" = hynor_tenant());--> statement-breakpoint
ALTER TABLE "financas"."categories" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "financas"."categories" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant" ON "financas"."categories" USING (hynor_tenant() IS NULL OR "user_id" = hynor_tenant()) WITH CHECK (hynor_tenant() IS NULL OR "user_id" = hynor_tenant());--> statement-breakpoint
ALTER TABLE "financas"."debts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "financas"."debts" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant" ON "financas"."debts" USING (hynor_tenant() IS NULL OR "user_id" = hynor_tenant()) WITH CHECK (hynor_tenant() IS NULL OR "user_id" = hynor_tenant());--> statement-breakpoint
ALTER TABLE "financas"."imports" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "financas"."imports" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant" ON "financas"."imports" USING (hynor_tenant() IS NULL OR "user_id" = hynor_tenant()) WITH CHECK (hynor_tenant() IS NULL OR "user_id" = hynor_tenant());--> statement-breakpoint
ALTER TABLE "financas"."finance_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "financas"."finance_settings" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant" ON "financas"."finance_settings" USING (hynor_tenant() IS NULL OR "user_id" = hynor_tenant()) WITH CHECK (hynor_tenant() IS NULL OR "user_id" = hynor_tenant());--> statement-breakpoint
ALTER TABLE "financas"."goal_contributions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "financas"."goal_contributions" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant" ON "financas"."goal_contributions" USING (hynor_tenant() IS NULL OR "user_id" = hynor_tenant()) WITH CHECK (hynor_tenant() IS NULL OR "user_id" = hynor_tenant());--> statement-breakpoint
ALTER TABLE "financas"."goals" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "financas"."goals" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant" ON "financas"."goals" USING (hynor_tenant() IS NULL OR "user_id" = hynor_tenant()) WITH CHECK (hynor_tenant() IS NULL OR "user_id" = hynor_tenant());--> statement-breakpoint
ALTER TABLE "financas"."recurrences" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "financas"."recurrences" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant" ON "financas"."recurrences" USING (hynor_tenant() IS NULL OR "user_id" = hynor_tenant()) WITH CHECK (hynor_tenant() IS NULL OR "user_id" = hynor_tenant());--> statement-breakpoint
ALTER TABLE "financas"."rules" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "financas"."rules" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant" ON "financas"."rules" USING (hynor_tenant() IS NULL OR "user_id" = hynor_tenant()) WITH CHECK (hynor_tenant() IS NULL OR "user_id" = hynor_tenant());--> statement-breakpoint
ALTER TABLE "financas"."transactions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "financas"."transactions" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant" ON "financas"."transactions" USING (hynor_tenant() IS NULL OR "user_id" = hynor_tenant()) WITH CHECK (hynor_tenant() IS NULL OR "user_id" = hynor_tenant());
