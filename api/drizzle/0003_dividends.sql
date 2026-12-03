CREATE TABLE "dividend_sources" (
	"key" text PRIMARY KEY NOT NULL,
	"status" text DEFAULT 'ok' NOT NULL,
	"fetched_at" timestamp with time zone,
	"error" text
);
--> statement-breakpoint
CREATE TABLE "market_dividends" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_key" text NOT NULL,
	"isin" text DEFAULT '' NOT NULL,
	"ex_date" date NOT NULL,
	"pay_date" date,
	"value" numeric(24, 8) NOT NULL,
	"kind" text NOT NULL,
	"currency" text DEFAULT 'BRL' NOT NULL,
	"related_to" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
ALTER TABLE "market_dividends" ADD CONSTRAINT "market_dividends_source_key_dividend_sources_key_fk" FOREIGN KEY ("source_key") REFERENCES "public"."dividend_sources"("key") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "market_dividends_source_date" ON "market_dividends" USING btree ("source_key","ex_date");