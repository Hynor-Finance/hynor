CREATE TABLE "market_quotes" (
	"series_key" text NOT NULL,
	"date" date NOT NULL,
	"value" numeric(24, 8) NOT NULL,
	CONSTRAINT "market_quotes_series_key_date_pk" PRIMARY KEY("series_key","date")
);
--> statement-breakpoint
CREATE TABLE "market_series" (
	"key" text PRIMARY KEY NOT NULL,
	"provider" text NOT NULL,
	"remote_id" text NOT NULL,
	"currency" text DEFAULT 'BRL' NOT NULL,
	"status" text DEFAULT 'ok' NOT NULL,
	"last_date" date,
	"covered_from" date,
	"fetched_at" timestamp with time zone,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "market_splits" (
	"series_key" text NOT NULL,
	"date" date NOT NULL,
	"split_from" integer NOT NULL,
	"split_to" integer NOT NULL,
	CONSTRAINT "market_splits_series_key_date_pk" PRIMARY KEY("series_key","date")
);
--> statement-breakpoint
ALTER TABLE "assets" ADD COLUMN "quote_series" text;--> statement-breakpoint
ALTER TABLE "assets" ADD COLUMN "quote_checked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "market_quotes" ADD CONSTRAINT "market_quotes_series_key_market_series_key_fk" FOREIGN KEY ("series_key") REFERENCES "public"."market_series"("key") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "market_splits" ADD CONSTRAINT "market_splits_series_key_market_series_key_fk" FOREIGN KEY ("series_key") REFERENCES "public"."market_series"("key") ON DELETE cascade ON UPDATE no action;