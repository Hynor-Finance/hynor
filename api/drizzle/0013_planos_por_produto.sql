ALTER TABLE "subscriptions" ALTER COLUMN "plan" SET DEFAULT 'personal-monthly';--> statement-breakpoint
-- Planos do Hynor Cloud antigo viram o Conjunto, que libera os dois produtos: ninguém perde acesso.
UPDATE "subscriptions" SET "plan" = 'personal-monthly' WHERE "plan" = 'cloud-monthly';--> statement-breakpoint
UPDATE "subscriptions" SET "plan" = 'personal-yearly' WHERE "plan" = 'cloud-yearly';
