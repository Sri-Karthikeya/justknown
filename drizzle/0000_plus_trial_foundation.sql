CREATE TABLE IF NOT EXISTS "trial_claims" (
	"id" serial PRIMARY KEY NOT NULL,
	"uid" varchar(100) NOT NULL,
	"email_hash" varchar(64) NOT NULL,
	"plan" varchar(20) DEFAULT 'plus' NOT NULL,
	"started_at" timestamp DEFAULT now() NOT NULL,
	"expires_at" timestamp NOT NULL,
	"ip_hash" varchar(64),
	"firebase_synced_at" timestamp
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "trial_claims_uid_uidx" ON "trial_claims" USING btree ("uid");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "trial_claims_email_uidx" ON "trial_claims" USING btree ("email_hash");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "rate_limits" (
	"key" varchar(200) NOT NULL,
	"window_start" timestamp NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "rate_limits_key_window_start_pk" PRIMARY KEY("key", "window_start")
);
