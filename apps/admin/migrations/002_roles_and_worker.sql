-- Migration 002: Least-privilege database roles for worker (read-only on risk) and admin panel

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'predock_worker_ro') THEN
    CREATE ROLE predock_worker_ro NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'predock_admin_rw') THEN
    CREATE ROLE predock_admin_rw NOLOGIN;
  END IF;
END
$$;

-- Worker reads off-chain risk settings & published risk policy & blocklist, and writes heartbeat/rejection counters only
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM predock_worker_ro;
GRANT USAGE ON SCHEMA public TO predock_worker_ro;
GRANT SELECT ON risk_settings, risk_policy_versions, user_blocks TO predock_worker_ro;
GRANT SELECT, INSERT, UPDATE ON worker_status TO predock_worker_ro;
GRANT SELECT, INSERT ON price_check_rejections TO predock_worker_ro;

-- Admin panel role: read/write operational tables, strictly insert-only on audit_log
GRANT USAGE ON SCHEMA public TO predock_admin_rw;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  admin_accounts, admin_proposals, auth_nonces, auth_rate_limits,
  admin_sessions, risk_settings, risk_policy_versions, incidents,
  incident_steps, user_notes, user_flags, user_blocks, idempotency_keys,
  worker_status, price_check_rejections
TO predock_admin_rw;
GRANT SELECT, INSERT ON audit_log TO predock_admin_rw;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO predock_admin_rw;
