-- Migration 001: PREDOCK Admin core tables and append-only audit log

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS admin_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  address TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('viewer', 'editor', 'admin')),
  label TEXT NOT NULL DEFAULT '',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by TEXT,
  last_sign_in_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS admin_proposals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  action TEXT NOT NULL CHECK (action IN ('add', 'remove', 'role')),
  target_address TEXT NOT NULL,
  target_role TEXT CHECK (target_role IN ('viewer', 'editor', 'admin')),
  target_label TEXT NOT NULL DEFAULT '',
  proposed_by TEXT NOT NULL,
  proposed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'rejected')),
  confirmed_by TEXT,
  confirmed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS auth_nonces (
  nonce TEXT PRIMARY KEY,
  address TEXT NOT NULL,
  domain TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS auth_rate_limits (
  address TEXT PRIMARY KEY,
  failed_count INT NOT NULL DEFAULT 0,
  first_failed_at TIMESTAMPTZ,
  locked_until TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash TEXT PRIMARY KEY,
  address TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('viewer', 'editor', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  last_resigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_admin_sessions_address ON admin_sessions (address);

CREATE TABLE IF NOT EXISTS risk_settings (
  key TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT '',
  current_value JSONB NOT NULL,
  proposed_value JSONB,
  proposed_by TEXT,
  proposed_at TIMESTAMPTZ,
  confirmed_by TEXT,
  confirmed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO risk_settings (key, label, unit, current_value)
VALUES
  ('min_pool_liquidity_usd', 'Minimum pool liquidity per pool', 'USD', '25000'::jsonb),
  ('spot_deviation_bps', 'Spot deviation limit', 'bps', '150'::jsonb),
  ('max_move_per_round_bps', 'Max price move per round', 'bps', '500'::jsonb),
  ('price_staleness_sec', 'Price staleness limit', 'seconds', '30'::jsonb),
  ('batch_list', 'Worker batch asset list', 'JSON', '[{"assetId":1,"ticker":"NVDA"},{"assetId":2,"ticker":"TSLA"}]'::jsonb)
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS risk_policy_versions (
  id SERIAL PRIMARY KEY,
  version_num INT NOT NULL UNIQUE,
  markdown TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  published_by TEXT,
  published_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS incidents (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('normal', 'paused', 'investigating', 'resolved')),
  severity TEXT NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  opened_by TEXT NOT NULL,
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_by TEXT,
  resolved_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS incident_steps (
  id SERIAL PRIMARY KEY,
  incident_id INT NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
  author TEXT NOT NULL,
  step_note TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_notes (
  id SERIAL PRIMARY KEY,
  wallet TEXT NOT NULL,
  note TEXT NOT NULL,
  author TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_notes_wallet ON user_notes (lower(wallet));

CREATE TABLE IF NOT EXISTS user_flags (
  id SERIAL PRIMARY KEY,
  wallet TEXT NOT NULL,
  flag TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  author TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_flags_wallet ON user_flags (lower(wallet));

CREATE TABLE IF NOT EXISTS user_blocks (
  wallet TEXT PRIMARY KEY,
  blocked BOOLEAN NOT NULL DEFAULT TRUE,
  reason TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_log (
  id BIGSERIAL PRIMARY KEY,
  who TEXT NOT NULL,
  role TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  action TEXT NOT NULL,
  target TEXT NOT NULL,
  old_value JSONB,
  new_value JSONB,
  result TEXT NOT NULL,
  prev_hash TEXT NOT NULL,
  entry_hash TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_log_created_at ON audit_log (created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_audit_log_who ON audit_log (lower(who));
CREATE INDEX IF NOT EXISTS idx_audit_log_action ON audit_log (action);

CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS audit_log_no_update ON audit_log;
CREATE TRIGGER audit_log_no_update
  BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();

CREATE TABLE IF NOT EXISTS idempotency_keys (
  idempotency_key TEXT NOT NULL,
  actor TEXT NOT NULL,
  method TEXT NOT NULL,
  path TEXT NOT NULL,
  status_code INT NOT NULL,
  response_body JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (idempotency_key, actor, method, path)
);

CREATE TABLE IF NOT EXISTS worker_status (
  id INT PRIMARY KEY CHECK (id = 1),
  last_tick_at TIMESTAMPTZ,
  keeper_address TEXT,
  keeper_balance_wei TEXT,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS price_check_rejections (
  id BIGSERIAL PRIMARY KEY,
  asset_id INT NOT NULL,
  round_id BIGINT,
  reason TEXT NOT NULL,
  rejected_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_price_check_rejections_time ON price_check_rejections (rejected_at DESC);
