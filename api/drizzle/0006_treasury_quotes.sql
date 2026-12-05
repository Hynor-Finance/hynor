-- Tesouro titles now have a price source. Those created before were checked
-- and found none; clearing the check makes the next sync link them.
UPDATE "assets" SET "quote_checked_at" = NULL WHERE "asset_class" = 'treasury' AND "quote_series" IS NULL;
