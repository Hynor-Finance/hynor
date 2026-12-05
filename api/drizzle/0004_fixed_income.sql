CREATE TABLE "fixed_income_terms" (
	"asset_id" uuid PRIMARY KEY NOT NULL,
	"product" text NOT NULL,
	"issuer" text NOT NULL,
	"indexer" text NOT NULL,
	"rate" numeric(9, 4) NOT NULL,
	"start_date" date NOT NULL,
	"maturity" date,
	CONSTRAINT "fixed_income_rate" CHECK ("fixed_income_terms"."rate" >= 0)
);
--> statement-breakpoint
ALTER TABLE "fixed_income_terms" ADD CONSTRAINT "fixed_income_terms_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."assets"("id") ON DELETE cascade ON UPDATE no action;