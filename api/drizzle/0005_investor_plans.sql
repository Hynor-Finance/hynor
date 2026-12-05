CREATE TABLE "investor_plans" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"targets" jsonb,
	"passive_income" numeric(18, 2),
	"wealth_target" numeric(18, 2),
	"wealth_date" date,
	"monthly_contribution" numeric(18, 2),
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "investor_plan_wealth" CHECK (("investor_plans"."wealth_target" is null) = ("investor_plans"."wealth_date" is null)),
	CONSTRAINT "investor_plan_positive" CHECK (coalesce("investor_plans"."passive_income", 1) > 0 and coalesce("investor_plans"."wealth_target", 1) > 0 and coalesce("investor_plans"."monthly_contribution", 1) > 0)
);
--> statement-breakpoint
ALTER TABLE "investor_plans" ADD CONSTRAINT "investor_plans_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;