ALTER TABLE "saved_quotes" ADD COLUMN "profile" jsonb;--> statement-breakpoint
ALTER TABLE "saved_quotes" ADD COLUMN "one_time_setup_paise" bigint;--> statement-breakpoint
ALTER TABLE "saved_quotes" ADD COLUMN "contract_months" integer;--> statement-breakpoint
ALTER TABLE "saved_quotes" ADD COLUMN "seal" text;