ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS reference varchar(24),
  ADD COLUMN IF NOT EXISTS session_expires_at timestamp,
  ADD COLUMN IF NOT EXISTS payee_upi_snapshot varchar(100),
  ADD COLUMN IF NOT EXISTS screenshot_path text,
  ADD COLUMN IF NOT EXISTS screenshot_bytes integer,
  ADD COLUMN IF NOT EXISTS ocr_status varchar(12),
  ADD COLUMN IF NOT EXISTS ocr_amount_paise integer,
  ADD COLUMN IF NOT EXISTS ocr_candidates jsonb,
  ADD COLUMN IF NOT EXISTS ocr_confidence integer,
  ADD COLUMN IF NOT EXISTS ocr_ms integer,
  ADD COLUMN IF NOT EXISTS ocr_engine varchar(20),
  ADD COLUMN IF NOT EXISTS flags text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS grant_starts_at timestamp,
  ADD COLUMN IF NOT EXISTS approved_at timestamp,
  ADD COLUMN IF NOT EXISTS approved_by varchar(100),
  ADD COLUMN IF NOT EXISTS revoked_at timestamp,
  ADD COLUMN IF NOT EXISTS revoked_by varchar(100),
  ADD COLUMN IF NOT EXISTS revoke_reason text,
  ADD COLUMN IF NOT EXISTS admin_note text,
  ADD COLUMN IF NOT EXISTS ip_hash varchar(64),
  ADD COLUMN IF NOT EXISTS created_at timestamp DEFAULT now();
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS payments_reference_uidx ON payments (reference);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS payments_one_open_session ON payments (uid) WHERE status = 'awaiting_payment';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_payments_status_submitted ON payments (status, submitted_at DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_payments_email ON payments (lower(email));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS payment_settings (
  id integer PRIMARY KEY DEFAULT 1,
  upi_id varchar(100),
  payee_name varchar(50),
  is_active boolean NOT NULL DEFAULT false,
  updated_by varchar(100),
  updated_at timestamp DEFAULT now(),
  CONSTRAINT payment_settings_single_row CHECK (id = 1)
);
--> statement-breakpoint
INSERT INTO payment_settings (id, is_active) VALUES (1, false) ON CONFLICT (id) DO NOTHING;
