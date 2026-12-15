import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool, type PoolClient } from 'pg';
import { computeAuditEntryHash } from './audit.js';
import {
  LOCKOUT_MS,
  MAX_FAILED_ATTEMPTS,
  SESSION_MAX_MS,
} from './auth.js';
import type {
  ActivitySummaryRow,
  AdminAccount,
  AdminProposal,
  AdminRole,
  AdminSession,
  AuditEntry,
  AuthNonceRecord,
  IncidentRecord,
  IncidentState,
  IncidentStep,
  RateLimitRecord,
  RiskPolicyVersion,
  RiskSettingRow,
  UserBlock,
  UserFlag,
  UserNote,
  WorkerStatusRecord,
} from './types.js';

export interface AppendAuditInput {
  who: string;
  role: string;
  action: string;
  target: string;
  oldValue?: unknown;
  newValue?: unknown;
  result: string;
}

export interface ActivityTodayTotals {
  betsToday: number;
  volumeTodayUsdc: string;
}

export interface AnalyticsBundle {
  dailyVolume: Array<{ day: string; volumeUsdc: string; bets: number; uniqueWallets: number }>;
  priceRejectionsByReason: Array<{ reason: string; total: number }>;
}

export interface AdminStore {
  ensureInitialized: () => Promise<void>;
  countAdmins: () => Promise<number>;
  getAdminByAddress: (address: string) => Promise<AdminAccount | null>;
  listAdmins: () => Promise<AdminAccount[]>;
  seedInitialAdmin: (address: string, label?: string) => Promise<AdminAccount>;
  touchAdminSignIn: (address: string) => Promise<void>;

  listAdminProposals: () => Promise<AdminProposal[]>;
  createAdminProposal: (input: {
    action: 'add' | 'remove' | 'role';
    targetAddress: string;
    targetRole: AdminRole | null;
    targetLabel: string;
    proposedBy: string;
  }) => Promise<AdminProposal>;
  confirmAdminProposal: (
    proposalId: string,
    confirmingAdmin: string,
  ) => Promise<{ proposal: AdminProposal; updatedAdmin: AdminAccount | null }>;

  createNonce: (record: AuthNonceRecord) => Promise<void>;
  consumeNonce: (nonce: string, address: string, domain: string, nowIso: string) => Promise<boolean>;

  getRateLimit: (address: string) => Promise<RateLimitRecord | null>;
  recordFailedAttempt: (address: string, nowMs: number) => Promise<RateLimitRecord>;
  clearRateLimit: (address: string) => Promise<void>;

  createSession: (input: {
    tokenHash: string;
    address: string;
    role: AdminRole;
    nowMs: number;
  }) => Promise<AdminSession>;
  getSession: (tokenHash: string) => Promise<AdminSession | null>;
  touchSession: (tokenHash: string, nowIso: string) => Promise<void>;
  updateSessionResign: (tokenHash: string, nowIso: string) => Promise<void>;
  revokeSession: (tokenHash: string) => Promise<void>;

  listRiskSettings: () => Promise<RiskSettingRow[]>;
  proposeRiskSetting: (
    key: string,
    proposedValue: unknown,
    proposedBy: string,
  ) => Promise<RiskSettingRow>;
  confirmRiskSetting: (key: string, confirmedBy: string) => Promise<RiskSettingRow>;

  listRiskPolicyVersions: (page: number, pageSize: number) => Promise<{ rows: RiskPolicyVersion[]; total: number }>;
  getRiskPolicyVersion: (id: number) => Promise<RiskPolicyVersion | null>;
  getPublishedRiskPolicy: () => Promise<RiskPolicyVersion | null>;
  createRiskPolicyDraft: (input: {
    markdown: string;
    summary: string;
    createdBy: string;
  }) => Promise<RiskPolicyVersion>;
  publishRiskPolicyVersion: (id: number, publishedBy: string) => Promise<RiskPolicyVersion>;

  listIncidents: (page: number, pageSize: number) => Promise<{ rows: IncidentRecord[]; total: number }>;
  createIncident: (input: {
    title: string;
    state: IncidentState;
    severity: 'low' | 'medium' | 'high' | 'critical';
    openedBy: string;
    initialStep?: string;
  }) => Promise<IncidentRecord>;
  addIncidentStep: (input: {
    incidentId: number;
    author: string;
    stepNote: string;
    nextState?: IncidentState;
  }) => Promise<IncidentStep>;

  searchUsers: (
    query: string,
    page: number,
    pageSize: number,
  ) => Promise<{ rows: ActivitySummaryRow[]; total: number }>;
  getUserOpsDetail: (wallet: string) => Promise<{
    wallet: string;
    notes: UserNote[];
    flags: UserFlag[];
    block: UserBlock | null;
    summary: ActivitySummaryRow | null;
  }>;
  addUserNote: (wallet: string, note: string, author: string) => Promise<UserNote>;
  addUserFlag: (wallet: string, flag: string, author: string) => Promise<UserFlag>;
  setUserBlock: (
    wallet: string,
    blocked: boolean,
    reason: string,
    updatedBy: string,
  ) => Promise<UserBlock>;

  appendAudit: (input: AppendAuditInput) => Promise<AuditEntry>;
  listAudit: (params: {
    who?: string;
    action?: string;
    fromDate?: string;
    toDate?: string;
    page: number;
    pageSize: number;
  }) => Promise<{ rows: AuditEntry[]; total: number }>;
  getAllAuditAsc: () => Promise<AuditEntry[]>;

  getIdempotentResponse: (
    key: string,
    actor: string,
    method: string,
    reqPath: string,
  ) => Promise<{ statusCode: number; responseBody: unknown } | null>;
  saveIdempotentResponse: (
    key: string,
    actor: string,
    method: string,
    reqPath: string,
    statusCode: number,
    responseBody: unknown,
  ) => Promise<void>;

  getWorkerStatus: () => Promise<WorkerStatusRecord>;
  getActivityTodayTotals: () => Promise<ActivityTodayTotals>;
  getAnalytics: (days?: number) => Promise<AnalyticsBundle>;
}

const DEFAULT_SETTINGS: Array<{ key: string; label: string; unit: string; currentValue: unknown }> = [
  { key: 'min_pool_liquidity_usd', label: 'Minimum pool liquidity per pool', unit: 'USD', currentValue: 25000 },
  { key: 'spot_deviation_bps', label: 'Spot deviation limit', unit: 'bps', currentValue: 150 },
  { key: 'max_move_per_round_bps', label: 'Max price move per round', unit: 'bps', currentValue: 500 },
  { key: 'price_staleness_sec', label: 'Price staleness limit', unit: 'seconds', currentValue: 30 },
  {
    key: 'batch_list',
    label: 'Worker active asset list',
    unit: 'JSON',
    currentValue: [
      { assetId: 1, ticker: 'NVDA' },
      { assetId: 2, ticker: 'TSLA' },
    ],
  },
];

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string') return new Date(value).toISOString();
  return new Date().toISOString();
}

export const ADMIN_MIGRATION_FILES = [
  '001_admin_core.sql',
  '002_roles_and_worker.sql',
] as const;

export const AUDIT_LOG_ADVISORY_LOCK_KEY = 742910421;

export class PgAdminStore implements AdminStore {
  private pool: Pool;
  private initialized = false;

  constructor(connectionString?: string, poolOverride?: Pool) {
    if (poolOverride) {
      this.pool = poolOverride;
      return;
    }
    const url = (connectionString ?? process.env.NEON_DATABASE_URL ?? '').trim();
    if (!url) {
      throw new Error('NEON_DATABASE_URL is not configured');
    }
    this.pool = new Pool({
      connectionString: url,
      ssl: url.includes('localhost') || url.includes('127.0.0.1') ? undefined : { rejectUnauthorized: false },
      max: 10,
    });
  }

  async ensureInitialized(): Promise<void> {
    if (this.initialized) return;
    const __dirname = path.dirname(fileURLToPath(import.meta.url));
    const migrationsDir = path.resolve(__dirname, '../../migrations');
    if (!fs.existsSync(migrationsDir)) {
      this.initialized = true;
      return;
    }

    const client = await this.pool.connect();
    try {
      const checkRes = await client.query(
        `SELECT current_user AS current_user,
                CASE
                  WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'predock_admin_rw')
                  THEN pg_has_role(current_user, 'predock_admin_rw', 'MEMBER')
                  ELSE FALSE
                END AS has_admin_rw,
                to_regclass('public.schema_migrations') IS NOT NULL AS has_migrations_table,
                to_regclass('public.admin_accounts') IS NOT NULL AS has_admin_accounts,
                to_regclass('public.audit_log') IS NOT NULL AS has_audit_log`,
      );
      const meta = checkRes.rows[0] as
        | {
            current_user?: string;
            has_admin_rw?: boolean;
            has_migrations_table?: boolean;
            has_admin_accounts?: boolean;
            has_audit_log?: boolean;
          }
        | undefined;

      const currentUser = String(meta?.current_user ?? '').toLowerCase();
      if (currentUser === 'predock_app') {
        throw new Error(
          'FORBIDDEN:Admin server must not connect as predock_app; configure NEON_DATABASE_URL with predock_admin_login',
        );
      }
      if (currentUser && currentUser !== 'predock_admin_login' && !meta?.has_admin_rw) {
        console.warn(
          `[PREDOCK Admin] Connected as "${currentUser}" instead of predock_admin_login (predock_admin_rw).`,
        );
      }

      const filesOnDisk = fs
        .readdirSync(migrationsDir)
        .filter((f) => f.endsWith('.sql'))
        .sort();
      const files = ADMIN_MIGRATION_FILES.filter((name) => filesOnDisk.includes(name));

      const schemaReady = Boolean(meta?.has_admin_accounts && meta?.has_audit_log);
      if (!meta?.has_migrations_table) {
        await client.query(
          'CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())',
        );
      }

      for (const file of files) {
        try {
          const applied = await client.query(
            'SELECT version FROM schema_migrations WHERE version = $1 LIMIT 1',
            [file],
          );
          if (applied.rowCount && applied.rowCount > 0) continue;
        } catch (err) {
          const code = (err as { code?: string })?.code;
          if (code === '42501' && schemaReady) {
            this.initialized = true;
            return;
          }
          throw err;
        }

        const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
        await client.query('BEGIN');
        try {
          await client.query(sql);
          await client.query(
            'INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING',
            [file],
          );
          await client.query('COMMIT');
        } catch (err) {
          await client.query('ROLLBACK');
          throw err;
        }
      }
      this.initialized = true;
    } finally {
      client.release();
    }
  }

  private mapAdmin(row: Record<string, unknown>): AdminAccount {
    return {
      id: String(row.id),
      address: String(row.address).toLowerCase(),
      role: row.role as AdminRole,
      label: String(row.label ?? ''),
      active: Boolean(row.active),
      createdAt: toIso(row.created_at),
      createdBy: row.created_by ? String(row.created_by) : null,
      lastSignInAt: row.last_sign_in_at ? toIso(row.last_sign_in_at) : null,
    };
  }

  async countAdmins(): Promise<number> {
    const res = await this.pool.query('SELECT COUNT(*)::int AS cnt FROM admin_accounts WHERE active = TRUE');
    return Number(res.rows[0]?.cnt ?? 0);
  }

  async getAdminByAddress(address: string): Promise<AdminAccount | null> {
    const res = await this.pool.query(
      'SELECT * FROM admin_accounts WHERE lower(address) = lower($1) AND active = TRUE LIMIT 1',
      [address],
    );
    return res.rows[0] ? this.mapAdmin(res.rows[0]) : null;
  }

  async listAdmins(): Promise<AdminAccount[]> {
    const res = await this.pool.query('SELECT * FROM admin_accounts WHERE active = TRUE ORDER BY created_at ASC');
    return res.rows.map((r) => this.mapAdmin(r));
  }

  async seedInitialAdmin(address: string, label = 'Initial Admin'): Promise<AdminAccount> {
    const normalized = address.toLowerCase();
    const res = await this.pool.query(
      `INSERT INTO admin_accounts (address, role, label, active, created_by)
       VALUES ($1, 'admin', $2, TRUE, 'bootstrap')
       ON CONFLICT (address) DO UPDATE SET active = TRUE, role = 'admin'
       RETURNING *`,
      [normalized, label],
    );
    return this.mapAdmin(res.rows[0]);
  }

  async touchAdminSignIn(address: string): Promise<void> {
    await this.pool.query(
      'UPDATE admin_accounts SET last_sign_in_at = NOW() WHERE lower(address) = lower($1)',
      [address],
    );
  }

  private mapProposal(row: Record<string, unknown>): AdminProposal {
    return {
      id: String(row.id),
      action: row.action as 'add' | 'remove' | 'role',
      targetAddress: String(row.target_address).toLowerCase(),
      targetRole: row.target_role ? (row.target_role as AdminRole) : null,
      targetLabel: String(row.target_label ?? ''),
      proposedBy: String(row.proposed_by).toLowerCase(),
      proposedAt: toIso(row.proposed_at),
      status: row.status as 'pending' | 'confirmed' | 'rejected',
      confirmedBy: row.confirmed_by ? String(row.confirmed_by).toLowerCase() : null,
      confirmedAt: row.confirmed_at ? toIso(row.confirmed_at) : null,
    };
  }

  async listAdminProposals(): Promise<AdminProposal[]> {
    const res = await this.pool.query('SELECT * FROM admin_proposals ORDER BY proposed_at DESC LIMIT 50');
    return res.rows.map((r) => this.mapProposal(r));
  }

  async createAdminProposal(input: {
    action: 'add' | 'remove' | 'role';
    targetAddress: string;
    targetRole: AdminRole | null;
    targetLabel: string;
    proposedBy: string;
  }): Promise<AdminProposal> {
    const res = await this.pool.query(
      `INSERT INTO admin_proposals (action, target_address, target_role, target_label, proposed_by)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [
        input.action,
        input.targetAddress.toLowerCase(),
        input.targetRole,
        input.targetLabel,
        input.proposedBy.toLowerCase(),
      ],
    );
    return this.mapProposal(res.rows[0]);
  }

  async confirmAdminProposal(
    proposalId: string,
    confirmingAdmin: string,
  ): Promise<{ proposal: AdminProposal; updatedAdmin: AdminAccount | null }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const propRes = await client.query(
        'SELECT * FROM admin_proposals WHERE id = $1 FOR UPDATE',
        [proposalId],
      );
      if (!propRes.rows[0]) {
        throw new Error('NOT_FOUND:Admin proposal not found');
      }
      const prop = this.mapProposal(propRes.rows[0]);
      if (prop.status !== 'pending') {
        throw new Error('CONFLICT:Admin proposal is already finalized');
      }
      if (prop.proposedBy.toLowerCase() === confirmingAdmin.toLowerCase()) {
        throw new Error('FORBIDDEN:A second admin must confirm this change');
      }

      let updatedAdmin: AdminAccount | null = null;
      if (prop.action === 'add' || prop.action === 'role') {
        const roleToSet = prop.targetRole ?? 'viewer';
        const adm = await client.query(
          `INSERT INTO admin_accounts (address, role, label, active, created_by)
           VALUES ($1, $2, $3, TRUE, $4)
           ON CONFLICT (address) DO UPDATE
             SET role = EXCLUDED.role, label = EXCLUDED.label, active = TRUE
           RETURNING *`,
          [prop.targetAddress, roleToSet, prop.targetLabel, confirmingAdmin.toLowerCase()],
        );
        updatedAdmin = this.mapAdmin(adm.rows[0]);
      } else if (prop.action === 'remove') {
        const activeAdmins = await client.query(
          "SELECT COUNT(*)::int AS cnt FROM admin_accounts WHERE active = TRUE AND role = 'admin'",
        );
        const targetRes = await client.query(
          'SELECT role FROM admin_accounts WHERE lower(address) = lower($1) AND active = TRUE',
          [prop.targetAddress],
        );
        if (targetRes.rows[0]?.role === 'admin' && Number(activeAdmins.rows[0]?.cnt ?? 0) <= 1) {
          throw new Error('CONFLICT:Cannot remove the last active admin');
        }
        const adm = await client.query(
          'UPDATE admin_accounts SET active = FALSE WHERE lower(address) = lower($1) RETURNING *',
          [prop.targetAddress],
        );
        updatedAdmin = adm.rows[0] ? this.mapAdmin(adm.rows[0]) : null;
      }

      const updProp = await client.query(
        `UPDATE admin_proposals
         SET status = 'confirmed', confirmed_by = $2, confirmed_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [proposalId, confirmingAdmin.toLowerCase()],
      );

      await client.query('COMMIT');
      return { proposal: this.mapProposal(updProp.rows[0]), updatedAdmin };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async createNonce(record: AuthNonceRecord): Promise<void> {
    await this.pool.query(
      `INSERT INTO auth_nonces (nonce, address, domain, expires_at)
       VALUES ($1, $2, $3, $4)`,
      [record.nonce, record.address.toLowerCase(), record.domain, record.expiresAt],
    );
  }

  async consumeNonce(nonce: string, address: string, domain: string, nowIso: string): Promise<boolean> {
    const res = await this.pool.query(
      `UPDATE auth_nonces
       SET used_at = $4::timestamptz
       WHERE nonce = $1
         AND lower(address) = lower($2)
         AND domain = $3
         AND used_at IS NULL
         AND expires_at > $4::timestamptz
       RETURNING nonce`,
      [nonce, address, domain, nowIso],
    );
    return (res.rowCount ?? 0) > 0;
  }

  async getRateLimit(address: string): Promise<RateLimitRecord | null> {
    const res = await this.pool.query(
      'SELECT * FROM auth_rate_limits WHERE lower(address) = lower($1) LIMIT 1',
      [address],
    );
    if (!res.rows[0]) return null;
    const r = res.rows[0];
    return {
      address: String(r.address).toLowerCase(),
      failedCount: Number(r.failed_count),
      firstFailedAt: r.first_failed_at ? toIso(r.first_failed_at) : null,
      lockedUntil: r.locked_until ? toIso(r.locked_until) : null,
    };
  }

  async recordFailedAttempt(address: string, nowMs: number): Promise<RateLimitRecord> {
    const norm = address.toLowerCase();
    const existing = await this.getRateLimit(norm);
    const prevLockedUntil = existing?.lockedUntil ? Date.parse(existing.lockedUntil) : 0;
    const resetWindow =
      !existing ||
      (prevLockedUntil > 0 && nowMs >= prevLockedUntil) ||
      (existing.firstFailedAt ? nowMs - Date.parse(existing.firstFailedAt) > LOCKOUT_MS : false);

    const nextCount = resetWindow ? 1 : existing.failedCount + 1;
    const nextLockedUntil =
      nextCount >= MAX_FAILED_ATTEMPTS ? new Date(nowMs + LOCKOUT_MS).toISOString() : null;
    const firstFailedAt = resetWindow
      ? new Date(nowMs).toISOString()
      : existing?.firstFailedAt ?? new Date(nowMs).toISOString();

    await this.pool.query(
      `INSERT INTO auth_rate_limits (address, failed_count, first_failed_at, locked_until)
       VALUES ($1, $2, $3::timestamptz, $4::timestamptz)
       ON CONFLICT (address) DO UPDATE
       SET failed_count = EXCLUDED.failed_count,
           first_failed_at = EXCLUDED.first_failed_at,
           locked_until = EXCLUDED.locked_until`,
      [norm, nextCount, firstFailedAt, nextLockedUntil],
    );

    return {
      address: norm,
      failedCount: nextCount,
      firstFailedAt,
      lockedUntil: nextLockedUntil,
    };
  }

  async clearRateLimit(address: string): Promise<void> {
    await this.pool.query('DELETE FROM auth_rate_limits WHERE lower(address) = lower($1)', [address]);
  }

  async createSession(input: {
    tokenHash: string;
    address: string;
    role: AdminRole;
    nowMs: number;
  }): Promise<AdminSession> {
    const createdAt = new Date(input.nowMs).toISOString();
    const expiresAt = new Date(input.nowMs + SESSION_MAX_MS).toISOString();
    await this.pool.query(
      `INSERT INTO admin_sessions (token_hash, address, role, created_at, last_active_at, expires_at, last_resigned_at)
       VALUES ($1, $2, $3, $4::timestamptz, $4::timestamptz, $5::timestamptz, $4::timestamptz)`,
      [input.tokenHash, input.address.toLowerCase(), input.role, createdAt, expiresAt],
    );
    return {
      tokenHash: input.tokenHash,
      address: input.address.toLowerCase(),
      role: input.role,
      createdAt,
      lastActiveAt: createdAt,
      expiresAt,
      lastResignedAt: createdAt,
      revokedAt: null,
    };
  }

  async getSession(tokenHash: string): Promise<AdminSession | null> {
    const res = await this.pool.query('SELECT * FROM admin_sessions WHERE token_hash = $1 LIMIT 1', [
      tokenHash,
    ]);
    if (!res.rows[0]) return null;
    const r = res.rows[0];
    return {
      tokenHash: String(r.token_hash),
      address: String(r.address).toLowerCase(),
      role: r.role as AdminRole,
      createdAt: toIso(r.created_at),
      lastActiveAt: toIso(r.last_active_at),
      expiresAt: toIso(r.expires_at),
      lastResignedAt: toIso(r.last_resigned_at),
      revokedAt: r.revoked_at ? toIso(r.revoked_at) : null,
    };
  }

  async touchSession(tokenHash: string, nowIso: string): Promise<void> {
    await this.pool.query(
      'UPDATE admin_sessions SET last_active_at = $2::timestamptz WHERE token_hash = $1',
      [tokenHash, nowIso],
    );
  }

  async updateSessionResign(tokenHash: string, nowIso: string): Promise<void> {
    await this.pool.query(
      'UPDATE admin_sessions SET last_resigned_at = $2::timestamptz, last_active_at = $2::timestamptz WHERE token_hash = $1',
      [tokenHash, nowIso],
    );
  }

  async revokeSession(tokenHash: string): Promise<void> {
    await this.pool.query('UPDATE admin_sessions SET revoked_at = NOW() WHERE token_hash = $1', [
      tokenHash,
    ]);
  }

  private mapRiskSetting(r: Record<string, unknown>): RiskSettingRow {
    return {
      key: String(r.key),
      label: String(r.label),
      unit: String(r.unit ?? ''),
      currentValue: r.current_value,
      proposedValue: r.proposed_value ?? null,
      proposedBy: r.proposed_by ? String(r.proposed_by).toLowerCase() : null,
      proposedAt: r.proposed_at ? toIso(r.proposed_at) : null,
      confirmedBy: r.confirmed_by ? String(r.confirmed_by).toLowerCase() : null,
      confirmedAt: r.confirmed_at ? toIso(r.confirmed_at) : null,
      updatedAt: toIso(r.updated_at),
    };
  }

  async listRiskSettings(): Promise<RiskSettingRow[]> {
    const res = await this.pool.query('SELECT * FROM risk_settings ORDER BY key ASC');
    return res.rows.map((r) => this.mapRiskSetting(r));
  }

  async proposeRiskSetting(
    key: string,
    proposedValue: unknown,
    proposedBy: string,
  ): Promise<RiskSettingRow> {
    const res = await this.pool.query(
      `UPDATE risk_settings
       SET proposed_value = $2::jsonb, proposed_by = $3, proposed_at = NOW(), updated_at = NOW()
       WHERE key = $1
       RETURNING *`,
      [key, JSON.stringify(proposedValue), proposedBy.toLowerCase()],
    );
    if (!res.rows[0]) throw new Error('NOT_FOUND:Risk setting not found');
    return this.mapRiskSetting(res.rows[0]);
  }

  async confirmRiskSetting(key: string, confirmedBy: string): Promise<RiskSettingRow> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const cur = await client.query('SELECT * FROM risk_settings WHERE key = $1 FOR UPDATE', [key]);
      if (!cur.rows[0]) throw new Error('NOT_FOUND:Risk setting not found');
      const row = this.mapRiskSetting(cur.rows[0]);
      if (row.proposedValue === null || !row.proposedBy) {
        throw new Error('CONFLICT:No pending proposal to confirm');
      }
      if (row.proposedBy.toLowerCase() === confirmedBy.toLowerCase()) {
        throw new Error('FORBIDDEN:A second admin must confirm this risk setting change');
      }
      const upd = await client.query(
        `UPDATE risk_settings
         SET current_value = proposed_value,
             proposed_value = NULL,
             proposed_by = NULL,
             proposed_at = NULL,
             confirmed_by = $2,
             confirmed_at = NOW(),
             updated_at = NOW()
         WHERE key = $1
         RETURNING *`,
        [key, confirmedBy.toLowerCase()],
      );
      await client.query('COMMIT');
      return this.mapRiskSetting(upd.rows[0]);
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  private mapPolicyVersion(r: Record<string, unknown>): RiskPolicyVersion {
    return {
      id: Number(r.id),
      versionNum: Number(r.version_num),
      markdown: String(r.markdown),
      summary: String(r.summary ?? ''),
      createdBy: String(r.created_by).toLowerCase(),
      createdAt: toIso(r.created_at),
      isPublished: Boolean(r.is_published),
      publishedBy: r.published_by ? String(r.published_by).toLowerCase() : null,
      publishedAt: r.published_at ? toIso(r.published_at) : null,
    };
  }

  async listRiskPolicyVersions(
    page: number,
    pageSize: number,
  ): Promise<{ rows: RiskPolicyVersion[]; total: number }> {
    const offset = (page - 1) * pageSize;
    const [rowsRes, countRes] = await Promise.all([
      this.pool.query(
        'SELECT * FROM risk_policy_versions ORDER BY version_num DESC LIMIT $1 OFFSET $2',
        [pageSize, offset],
      ),
      this.pool.query('SELECT COUNT(*)::int AS cnt FROM risk_policy_versions'),
    ]);
    return {
      rows: rowsRes.rows.map((r) => this.mapPolicyVersion(r)),
      total: Number(countRes.rows[0]?.cnt ?? 0),
    };
  }

  async getRiskPolicyVersion(id: number): Promise<RiskPolicyVersion | null> {
    const res = await this.pool.query('SELECT * FROM risk_policy_versions WHERE id = $1 LIMIT 1', [id]);
    return res.rows[0] ? this.mapPolicyVersion(res.rows[0]) : null;
  }

  async getPublishedRiskPolicy(): Promise<RiskPolicyVersion | null> {
    const res = await this.pool.query(
      'SELECT * FROM risk_policy_versions WHERE is_published = TRUE ORDER BY published_at DESC LIMIT 1',
    );
    return res.rows[0] ? this.mapPolicyVersion(res.rows[0]) : null;
  }

  async createRiskPolicyDraft(input: {
    markdown: string;
    summary: string;
    createdBy: string;
  }): Promise<RiskPolicyVersion> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const maxRes = await client.query(
        'SELECT COALESCE(MAX(version_num), 0)::int AS max_v FROM risk_policy_versions',
      );
      const nextVersion = Number(maxRes.rows[0]?.max_v ?? 0) + 1;
      const ins = await client.query(
        `INSERT INTO risk_policy_versions (version_num, markdown, summary, created_by)
         VALUES ($1, $2, $3, $4)
         RETURNING *`,
        [nextVersion, input.markdown, input.summary, input.createdBy.toLowerCase()],
      );
      await client.query('COMMIT');
      return this.mapPolicyVersion(ins.rows[0]);
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async publishRiskPolicyVersion(id: number, publishedBy: string): Promise<RiskPolicyVersion> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const targetRes = await client.query(
        'SELECT * FROM risk_policy_versions WHERE id = $1 FOR UPDATE',
        [id],
      );
      if (!targetRes.rows[0]) throw new Error('NOT_FOUND:Policy version not found');
      const ver = this.mapPolicyVersion(targetRes.rows[0]);
      if (ver.createdBy.toLowerCase() === publishedBy.toLowerCase()) {
        throw new Error('FORBIDDEN:A second admin must confirm publishing this policy version');
      }
      await client.query('UPDATE risk_policy_versions SET is_published = FALSE WHERE is_published = TRUE');
      const upd = await client.query(
        `UPDATE risk_policy_versions
         SET is_published = TRUE, published_by = $2, published_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [id, publishedBy.toLowerCase()],
      );
      await client.query('COMMIT');
      return this.mapPolicyVersion(upd.rows[0]);
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async listIncidents(
    page: number,
    pageSize: number,
  ): Promise<{ rows: IncidentRecord[]; total: number }> {
    const offset = (page - 1) * pageSize;
    const [incRes, countRes] = await Promise.all([
      this.pool.query('SELECT * FROM incidents ORDER BY opened_at DESC, id DESC LIMIT $1 OFFSET $2', [
        pageSize,
        offset,
      ]),
      this.pool.query('SELECT COUNT(*)::int AS cnt FROM incidents'),
    ]);
    const ids = incRes.rows.map((r) => Number(r.id));
    const stepsMap = new Map<number, IncidentStep[]>();
    if (ids.length > 0) {
      const stepsRes = await this.pool.query(
        'SELECT * FROM incident_steps WHERE incident_id = ANY($1::int[]) ORDER BY created_at ASC, id ASC',
        [ids],
      );
      for (const s of stepsRes.rows) {
        const incId = Number(s.incident_id);
        const list = stepsMap.get(incId) ?? [];
        list.push({
          id: Number(s.id),
          incidentId: incId,
          author: String(s.author).toLowerCase(),
          stepNote: String(s.step_note),
          createdAt: toIso(s.created_at),
        });
        stepsMap.set(incId, list);
      }
    }

    return {
      rows: incRes.rows.map((r) => ({
        id: Number(r.id),
        title: String(r.title),
        state: r.state as IncidentState,
        severity: r.severity as 'low' | 'medium' | 'high' | 'critical',
        openedBy: String(r.opened_by).toLowerCase(),
        openedAt: toIso(r.opened_at),
        resolvedBy: r.resolved_by ? String(r.resolved_by).toLowerCase() : null,
        resolvedAt: r.resolved_at ? toIso(r.resolved_at) : null,
        steps: stepsMap.get(Number(r.id)) ?? [],
      })),
      total: Number(countRes.rows[0]?.cnt ?? 0),
    };
  }

  async createIncident(input: {
    title: string;
    state: IncidentState;
    severity: 'low' | 'medium' | 'high' | 'critical';
    openedBy: string;
    initialStep?: string;
  }): Promise<IncidentRecord> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const res = await client.query(
        `INSERT INTO incidents (title, state, severity, opened_by)
         VALUES ($1, $2, $3, $4)
         RETURNING *`,
        [input.title, input.state, input.severity, input.openedBy.toLowerCase()],
      );
      const r = res.rows[0];
      const steps: IncidentStep[] = [];
      if (input.initialStep) {
        const st = await client.query(
          `INSERT INTO incident_steps (incident_id, author, step_note)
           VALUES ($1, $2, $3)
           RETURNING *`,
          [r.id, input.openedBy.toLowerCase(), input.initialStep],
        );
        steps.push({
          id: Number(st.rows[0].id),
          incidentId: Number(r.id),
          author: String(st.rows[0].author).toLowerCase(),
          stepNote: String(st.rows[0].step_note),
          createdAt: toIso(st.rows[0].created_at),
        });
      }
      await client.query('COMMIT');
      return {
        id: Number(r.id),
        title: String(r.title),
        state: r.state as IncidentState,
        severity: r.severity as 'low' | 'medium' | 'high' | 'critical',
        openedBy: String(r.opened_by).toLowerCase(),
        openedAt: toIso(r.opened_at),
        resolvedBy: null,
        resolvedAt: null,
        steps,
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async addIncidentStep(input: {
    incidentId: number;
    author: string;
    stepNote: string;
    nextState?: IncidentState;
  }): Promise<IncidentStep> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const exists = await client.query('SELECT id FROM incidents WHERE id = $1', [input.incidentId]);
      if (!exists.rows[0]) throw new Error('NOT_FOUND:Incident not found');
      const st = await client.query(
        `INSERT INTO incident_steps (incident_id, author, step_note)
         VALUES ($1, $2, $3)
         RETURNING *`,
        [input.incidentId, input.author.toLowerCase(), input.stepNote],
      );
      if (input.nextState) {
        if (input.nextState === 'resolved') {
          await client.query(
            'UPDATE incidents SET state = $2, resolved_by = $3, resolved_at = NOW() WHERE id = $1',
            [input.incidentId, input.nextState, input.author.toLowerCase()],
          );
        } else {
          await client.query('UPDATE incidents SET state = $2 WHERE id = $1', [
            input.incidentId,
            input.nextState,
          ]);
        }
      }
      await client.query('COMMIT');
      return {
        id: Number(st.rows[0].id),
        incidentId: input.incidentId,
        author: String(st.rows[0].author).toLowerCase(),
        stepNote: String(st.rows[0].step_note),
        createdAt: toIso(st.rows[0].created_at),
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async searchUsers(
    query: string,
    page: number,
    pageSize: number,
  ): Promise<{ rows: ActivitySummaryRow[]; total: number }> {
    const offset = (page - 1) * pageSize;
    const trimmed = query.trim().toLowerCase();
    try {
      const whereSql = trimmed ? 'WHERE chain_id = 8453 AND lower(wallet) LIKE $1' : 'WHERE chain_id = 8453';
      const paramsList = trimmed ? [`%${trimmed}%`, pageSize, offset] : [pageSize, offset];
      const limitClause = trimmed ? 'LIMIT $2 OFFSET $3' : 'LIMIT $1 OFFSET $2';
      const [rowsRes, countRes] = await Promise.all([
        this.pool.query(
          `SELECT lower(wallet) AS wallet,
                  COUNT(*)::int AS bet_count,
                  COALESCE(SUM(amount), 0)::text AS total_staked,
                  MAX(created_at) AS last_bet_at
           FROM activity
           ${whereSql}
           GROUP BY lower(wallet)
           ORDER BY MAX(created_at) DESC
           ${limitClause}`,
          paramsList,
        ),
        this.pool.query(
          `SELECT COUNT(DISTINCT lower(wallet))::int AS cnt FROM activity ${whereSql}`,
          trimmed ? [`%${trimmed}%`] : [],
        ),
      ]);
      return {
        rows: rowsRes.rows.map((r) => ({
          wallet: String(r.wallet),
          betCount: Number(r.bet_count),
          totalStakedUsdc: String(r.total_staked),
          lastBetAt: r.last_bet_at ? toIso(r.last_bet_at) : null,
        })),
        total: Number(countRes.rows[0]?.cnt ?? 0),
      };
    } catch {
      return { rows: [], total: 0 };
    }
  }

  async getUserOpsDetail(wallet: string): Promise<{
    wallet: string;
    notes: UserNote[];
    flags: UserFlag[];
    block: UserBlock | null;
    summary: ActivitySummaryRow | null;
  }> {
    const norm = wallet.toLowerCase();
    const [notesRes, flagsRes, blockRes] = await Promise.all([
      this.pool.query('SELECT * FROM user_notes WHERE lower(wallet) = $1 ORDER BY created_at DESC LIMIT 50', [
        norm,
      ]),
      this.pool.query('SELECT * FROM user_flags WHERE lower(wallet) = $1 ORDER BY created_at DESC LIMIT 50', [
        norm,
      ]),
      this.pool.query('SELECT * FROM user_blocks WHERE lower(wallet) = $1 LIMIT 1', [norm]),
    ]);

    let summary: ActivitySummaryRow | null = null;
    try {
      const actRes = await this.pool.query(
        `SELECT lower(wallet) AS wallet,
                COUNT(*)::int AS bet_count,
                COALESCE(SUM(amount), 0)::text AS total_staked,
                MAX(created_at) AS last_bet_at
         FROM activity
         WHERE chain_id = 8453 AND lower(wallet) = $1
         GROUP BY lower(wallet)`,
        [norm],
      );
      if (actRes.rows[0]) {
        summary = {
          wallet: norm,
          betCount: Number(actRes.rows[0].bet_count),
          totalStakedUsdc: String(actRes.rows[0].total_staked),
          lastBetAt: actRes.rows[0].last_bet_at ? toIso(actRes.rows[0].last_bet_at) : null,
        };
      }
    } catch {
      summary = null;
    }

    return {
      wallet: norm,
      notes: notesRes.rows.map((r) => ({
        id: Number(r.id),
        wallet: String(r.wallet).toLowerCase(),
        note: String(r.note),
        author: String(r.author).toLowerCase(),
        createdAt: toIso(r.created_at),
      })),
      flags: flagsRes.rows.map((r) => ({
        id: Number(r.id),
        wallet: String(r.wallet).toLowerCase(),
        flag: String(r.flag),
        active: Boolean(r.active),
        author: String(r.author).toLowerCase(),
        createdAt: toIso(r.created_at),
      })),
      block: blockRes.rows[0]
        ? {
            wallet: String(blockRes.rows[0].wallet).toLowerCase(),
            blocked: Boolean(blockRes.rows[0].blocked),
            reason: String(blockRes.rows[0].reason),
            updatedBy: String(blockRes.rows[0].updated_by).toLowerCase(),
            updatedAt: toIso(blockRes.rows[0].updated_at),
          }
        : null,
      summary,
    };
  }

  async addUserNote(wallet: string, note: string, author: string): Promise<UserNote> {
    const res = await this.pool.query(
      `INSERT INTO user_notes (wallet, note, author) VALUES ($1, $2, $3) RETURNING *`,
      [wallet.toLowerCase(), note, author.toLowerCase()],
    );
    const r = res.rows[0];
    return {
      id: Number(r.id),
      wallet: String(r.wallet).toLowerCase(),
      note: String(r.note),
      author: String(r.author).toLowerCase(),
      createdAt: toIso(r.created_at),
    };
  }

  async addUserFlag(wallet: string, flag: string, author: string): Promise<UserFlag> {
    const res = await this.pool.query(
      `INSERT INTO user_flags (wallet, flag, active, author) VALUES ($1, $2, TRUE, $3) RETURNING *`,
      [wallet.toLowerCase(), flag, author.toLowerCase()],
    );
    const r = res.rows[0];
    return {
      id: Number(r.id),
      wallet: String(r.wallet).toLowerCase(),
      flag: String(r.flag),
      active: Boolean(r.active),
      author: String(r.author).toLowerCase(),
      createdAt: toIso(r.created_at),
    };
  }

  async setUserBlock(
    wallet: string,
    blocked: boolean,
    reason: string,
    updatedBy: string,
  ): Promise<UserBlock> {
    const res = await this.pool.query(
      `INSERT INTO user_blocks (wallet, blocked, reason, updated_by, updated_at)
       VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT (wallet) DO UPDATE
       SET blocked = EXCLUDED.blocked, reason = EXCLUDED.reason,
           updated_by = EXCLUDED.updated_by, updated_at = NOW()
       RETURNING *`,
      [wallet.toLowerCase(), blocked, reason, updatedBy.toLowerCase()],
    );
    const r = res.rows[0];
    return {
      wallet: String(r.wallet).toLowerCase(),
      blocked: Boolean(r.blocked),
      reason: String(r.reason),
      updatedBy: String(r.updated_by).toLowerCase(),
      updatedAt: toIso(r.updated_at),
    };
  }

  private async insertAuditRowWithClient(
    client: PoolClient,
    input: AppendAuditInput,
  ): Promise<AuditEntry> {
    await client.query('SELECT pg_advisory_xact_lock($1)', [AUDIT_LOG_ADVISORY_LOCK_KEY]);
    const latest = await client.query('SELECT entry_hash FROM audit_log ORDER BY id DESC LIMIT 1');
    const prevHash = latest.rows[0]?.entry_hash ? String(latest.rows[0].entry_hash) : 'GENESIS';
    const createdAt = new Date().toISOString();
    const oldVal = input.oldValue ?? null;
    const newVal = input.newValue ?? null;
    const entryHash = computeAuditEntryHash({
      prevHash,
      who: input.who,
      role: input.role,
      createdAt,
      action: input.action,
      target: input.target,
      oldValue: oldVal,
      newValue: newVal,
      result: input.result,
    });
    const ins = await client.query(
      `INSERT INTO audit_log (who, role, created_at, action, target, old_value, new_value, result, prev_hash, entry_hash)
       VALUES ($1, $2, $3::timestamptz, $4, $5, $6::jsonb, $7::jsonb, $8, $9, $10)
       RETURNING *`,
      [
        input.who.toLowerCase(),
        input.role,
        createdAt,
        input.action,
        input.target,
        oldVal === null ? null : JSON.stringify(oldVal),
        newVal === null ? null : JSON.stringify(newVal),
        input.result,
        prevHash,
        entryHash,
      ],
    );
    return this.mapAudit(ins.rows[0]);
  }

  private mapAudit(r: Record<string, unknown>): AuditEntry {
    return {
      id: Number(r.id),
      who: String(r.who).toLowerCase(),
      role: String(r.role),
      createdAt: toIso(r.created_at),
      action: String(r.action),
      target: String(r.target),
      oldValue: r.old_value ?? null,
      newValue: r.new_value ?? null,
      result: String(r.result),
      prevHash: String(r.prev_hash),
      entryHash: String(r.entry_hash),
    };
  }

  async appendAudit(input: AppendAuditInput): Promise<AuditEntry> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const entry = await this.insertAuditRowWithClient(client, input);
      await client.query('COMMIT');
      return entry;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async listAudit(params: {
    who?: string;
    action?: string;
    fromDate?: string;
    toDate?: string;
    page: number;
    pageSize: number;
  }): Promise<{ rows: AuditEntry[]; total: number }> {
    const conditions: string[] = [];
    const values: unknown[] = [];

    if (params.who?.trim()) {
      values.push(params.who.trim().toLowerCase());
      conditions.push(`lower(who) = $${values.length}`);
    }
    if (params.action?.trim()) {
      values.push(params.action.trim());
      conditions.push(`action = $${values.length}`);
    }
    if (params.fromDate?.trim()) {
      values.push(params.fromDate.trim());
      conditions.push(`created_at >= $${values.length}::timestamptz`);
    }
    if (params.toDate?.trim()) {
      values.push(params.toDate.trim());
      conditions.push(`created_at <= $${values.length}::timestamptz`);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const offset = (params.page - 1) * params.pageSize;

    const [rowsRes, countRes] = await Promise.all([
      this.pool.query(
        `SELECT * FROM audit_log ${where} ORDER BY id DESC LIMIT $${values.length + 1} OFFSET $${
          values.length + 2
        }`,
        [...values, params.pageSize, offset],
      ),
      this.pool.query(`SELECT COUNT(*)::int AS cnt FROM audit_log ${where}`, values),
    ]);

    return {
      rows: rowsRes.rows.map((r) => this.mapAudit(r)),
      total: Number(countRes.rows[0]?.cnt ?? 0),
    };
  }

  async getAllAuditAsc(): Promise<AuditEntry[]> {
    const res = await this.pool.query('SELECT * FROM audit_log ORDER BY id ASC');
    return res.rows.map((r) => this.mapAudit(r));
  }

  async getIdempotentResponse(
    key: string,
    actor: string,
    method: string,
    reqPath: string,
  ): Promise<{ statusCode: number; responseBody: unknown } | null> {
    const res = await this.pool.query(
      `SELECT status_code, response_body FROM idempotency_keys
       WHERE idempotency_key = $1 AND actor = $2 AND method = $3 AND path = $4
       LIMIT 1`,
      [key, actor.toLowerCase(), method, reqPath],
    );
    if (!res.rows[0]) return null;
    return {
      statusCode: Number(res.rows[0].status_code),
      responseBody: res.rows[0].response_body,
    };
  }

  async saveIdempotentResponse(
    key: string,
    actor: string,
    method: string,
    reqPath: string,
    statusCode: number,
    responseBody: unknown,
  ): Promise<void> {
    await this.pool.query(
      `INSERT INTO idempotency_keys (idempotency_key, actor, method, path, status_code, response_body)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb)
       ON CONFLICT DO NOTHING`,
      [key, actor.toLowerCase(), method, reqPath, statusCode, JSON.stringify(responseBody)],
    );
  }

  async getWorkerStatus(): Promise<WorkerStatusRecord> {
    const res = await this.pool.query('SELECT * FROM worker_status WHERE id = 1 LIMIT 1');
    if (!res.rows[0]) {
      return { lastTickAt: null, keeperAddress: null, keeperBalanceWei: null, notes: null };
    }
    const r = res.rows[0];
    return {
      lastTickAt: r.last_tick_at ? toIso(r.last_tick_at) : null,
      keeperAddress: r.keeper_address ? String(r.keeper_address) : null,
      keeperBalanceWei: r.keeper_balance_wei ? String(r.keeper_balance_wei) : null,
      notes: r.notes ? String(r.notes) : null,
    };
  }

  async getActivityTodayTotals(): Promise<ActivityTodayTotals> {
    try {
      const res = await this.pool.query(
        `SELECT COUNT(*)::int AS bets_today, COALESCE(SUM(amount), 0)::text AS volume_today
         FROM activity
         WHERE chain_id = 8453 AND created_at >= date_trunc('day', NOW())`,
      );
      return {
        betsToday: Number(res.rows[0]?.bets_today ?? 0),
        volumeTodayUsdc: String(res.rows[0]?.volume_today ?? '0'),
      };
    } catch {
      return { betsToday: 0, volumeTodayUsdc: '0' };
    }
  }

  async getAnalytics(days = 14): Promise<AnalyticsBundle> {
    let dailyVolume: AnalyticsBundle['dailyVolume'] = [];
    try {
      const volRes = await this.pool.query(
        `SELECT to_char(date_trunc('day', created_at), 'YYYY-MM-DD') AS day,
                COALESCE(SUM(amount), 0)::text AS volume_usdc,
                COUNT(*)::int AS bets,
                COUNT(DISTINCT lower(wallet))::int AS unique_wallets
         FROM activity
         WHERE chain_id = 8453
           AND created_at >= NOW() - ($1::int * INTERVAL '1 day')
         GROUP BY date_trunc('day', created_at)
         ORDER BY date_trunc('day', created_at) ASC`,
        [days],
      );
      dailyVolume = volRes.rows.map((r) => ({
        day: String(r.day),
        volumeUsdc: String(r.volume_usdc),
        bets: Number(r.bets),
        uniqueWallets: Number(r.unique_wallets),
      }));
    } catch {
      dailyVolume = [];
    }

    let priceRejectionsByReason: AnalyticsBundle['priceRejectionsByReason'] = [];
    try {
      const rejRes = await this.pool.query(
        `SELECT reason, COUNT(*)::int AS total
         FROM price_check_rejections
         WHERE rejected_at >= NOW() - ($1::int * INTERVAL '1 day')
         GROUP BY reason
         ORDER BY total DESC`,
        [days],
      );
      priceRejectionsByReason = rejRes.rows.map((r) => ({
        reason: String(r.reason),
        total: Number(r.total),
      }));
    } catch {
      priceRejectionsByReason = [];
    }

    return { dailyVolume, priceRejectionsByReason };
  }
}

export class MemoryAdminStore implements AdminStore {
  public admins: AdminAccount[] = [];
  public proposals: AdminProposal[] = [];
  public nonces = new Map<string, AuthNonceRecord>();
  public rateLimits = new Map<string, RateLimitRecord>();
  public sessions = new Map<string, AdminSession>();
  public riskSettings = new Map<string, RiskSettingRow>();
  public policyVersions: RiskPolicyVersion[] = [];
  public incidents: IncidentRecord[] = [];
  public notes: UserNote[] = [];
  public flags: UserFlag[] = [];
  public blocks = new Map<string, UserBlock>();
  public auditEntries: AuditEntry[] = [];
  public idempotency = new Map<string, { statusCode: number; responseBody: unknown }>();
  public workerStatus: WorkerStatusRecord = {
    lastTickAt: null,
    keeperAddress: null,
    keeperBalanceWei: null,
    notes: null,
  };
  public activityRows: Array<{
    wallet: string;
    amount: string;
    createdAt: string;
  }> = [];
  public priceRejections: Array<{ reason: string; rejectedAt: string }> = [];

  private seq = 1;

  constructor() {
    const now = new Date().toISOString();
    for (const def of DEFAULT_SETTINGS) {
      this.riskSettings.set(def.key, {
        ...def,
        proposedValue: null,
        proposedBy: null,
        proposedAt: null,
        confirmedBy: null,
        confirmedAt: null,
        updatedAt: now,
      });
    }
  }

  async ensureInitialized(): Promise<void> {}

  async countAdmins(): Promise<number> {
    return this.admins.filter((a) => a.active).length;
  }

  async getAdminByAddress(address: string): Promise<AdminAccount | null> {
    return (
      this.admins.find(
        (a) => a.active && a.address.toLowerCase() === address.toLowerCase(),
      ) ?? null
    );
  }

  async listAdmins(): Promise<AdminAccount[]> {
    return this.admins.filter((a) => a.active);
  }

  async seedInitialAdmin(address: string, label = 'Initial Admin'): Promise<AdminAccount> {
    const norm = address.toLowerCase();
    const existing = this.admins.find((a) => a.address === norm);
    if (existing) {
      existing.active = true;
      existing.role = 'admin';
      return existing;
    }
    const created: AdminAccount = {
      id: `adm-${this.seq++}`,
      address: norm,
      role: 'admin',
      label,
      active: true,
      createdAt: new Date().toISOString(),
      createdBy: 'bootstrap',
      lastSignInAt: null,
    };
    this.admins.push(created);
    return created;
  }

  async touchAdminSignIn(address: string): Promise<void> {
    const adm = await this.getAdminByAddress(address);
    if (adm) adm.lastSignInAt = new Date().toISOString();
  }

  async listAdminProposals(): Promise<AdminProposal[]> {
    return this.proposals.slice().reverse();
  }

  async createAdminProposal(input: {
    action: 'add' | 'remove' | 'role';
    targetAddress: string;
    targetRole: AdminRole | null;
    targetLabel: string;
    proposedBy: string;
  }): Promise<AdminProposal> {
    const prop: AdminProposal = {
      id: `prop-${this.seq++}`,
      action: input.action,
      targetAddress: input.targetAddress.toLowerCase(),
      targetRole: input.targetRole,
      targetLabel: input.targetLabel,
      proposedBy: input.proposedBy.toLowerCase(),
      proposedAt: new Date().toISOString(),
      status: 'pending',
      confirmedBy: null,
      confirmedAt: null,
    };
    this.proposals.push(prop);
    return prop;
  }

  async confirmAdminProposal(
    proposalId: string,
    confirmingAdmin: string,
  ): Promise<{ proposal: AdminProposal; updatedAdmin: AdminAccount | null }> {
    const prop = this.proposals.find((p) => p.id === proposalId);
    if (!prop) throw new Error('NOT_FOUND:Admin proposal not found');
    if (prop.status !== 'pending') throw new Error('CONFLICT:Admin proposal is already finalized');
    if (prop.proposedBy.toLowerCase() === confirmingAdmin.toLowerCase()) {
      throw new Error('FORBIDDEN:A second admin must confirm this change');
    }

    let updatedAdmin: AdminAccount | null = null;
    if (prop.action === 'add' || prop.action === 'role') {
      const existing = this.admins.find((a) => a.address === prop.targetAddress);
      if (existing) {
        existing.active = true;
        existing.role = prop.targetRole ?? 'viewer';
        existing.label = prop.targetLabel;
        updatedAdmin = existing;
      } else {
        updatedAdmin = {
          id: `adm-${this.seq++}`,
          address: prop.targetAddress,
          role: prop.targetRole ?? 'viewer',
          label: prop.targetLabel,
          active: true,
          createdAt: new Date().toISOString(),
          createdBy: confirmingAdmin.toLowerCase(),
          lastSignInAt: null,
        };
        this.admins.push(updatedAdmin);
      }
    } else if (prop.action === 'remove') {
      const activeAdmins = this.admins.filter((a) => a.active && a.role === 'admin');
      const target = this.admins.find((a) => a.active && a.address === prop.targetAddress);
      if (target?.role === 'admin' && activeAdmins.length <= 1) {
        throw new Error('CONFLICT:Cannot remove the last active admin');
      }
      if (target) {
        target.active = false;
        updatedAdmin = target;
      }
    }

    prop.status = 'confirmed';
    prop.confirmedBy = confirmingAdmin.toLowerCase();
    prop.confirmedAt = new Date().toISOString();
    return { proposal: prop, updatedAdmin };
  }

  async createNonce(record: AuthNonceRecord): Promise<void> {
    this.nonces.set(record.nonce, { ...record, address: record.address.toLowerCase() });
  }

  async consumeNonce(nonce: string, address: string, domain: string, nowIso: string): Promise<boolean> {
    const rec = this.nonces.get(nonce);
    if (!rec) return false;
    if (rec.usedAt !== null) return false;
    if (rec.address !== address.toLowerCase()) return false;
    if (rec.domain !== domain) return false;
    if (Date.parse(rec.expiresAt) <= Date.parse(nowIso)) return false;
    rec.usedAt = nowIso;
    return true;
  }

  async getRateLimit(address: string): Promise<RateLimitRecord | null> {
    return this.rateLimits.get(address.toLowerCase()) ?? null;
  }

  async recordFailedAttempt(address: string, nowMs: number): Promise<RateLimitRecord> {
    const norm = address.toLowerCase();
    const existing = this.rateLimits.get(norm);
    const prevLock = existing?.lockedUntil ? Date.parse(existing.lockedUntil) : 0;
    const reset =
      !existing ||
      (prevLock > 0 && nowMs >= prevLock) ||
      (existing.firstFailedAt ? nowMs - Date.parse(existing.firstFailedAt) > LOCKOUT_MS : false);
    const count = reset ? 1 : existing.failedCount + 1;
    const rec: RateLimitRecord = {
      address: norm,
      failedCount: count,
      firstFailedAt: reset ? new Date(nowMs).toISOString() : existing.firstFailedAt,
      lockedUntil: count >= MAX_FAILED_ATTEMPTS ? new Date(nowMs + LOCKOUT_MS).toISOString() : null,
    };
    this.rateLimits.set(norm, rec);
    return rec;
  }

  async clearRateLimit(address: string): Promise<void> {
    this.rateLimits.delete(address.toLowerCase());
  }

  async createSession(input: {
    tokenHash: string;
    address: string;
    role: AdminRole;
    nowMs: number;
  }): Promise<AdminSession> {
    const nowIso = new Date(input.nowMs).toISOString();
    const session: AdminSession = {
      tokenHash: input.tokenHash,
      address: input.address.toLowerCase(),
      role: input.role,
      createdAt: nowIso,
      lastActiveAt: nowIso,
      expiresAt: new Date(input.nowMs + SESSION_MAX_MS).toISOString(),
      lastResignedAt: nowIso,
      revokedAt: null,
    };
    this.sessions.set(input.tokenHash, session);
    return session;
  }

  async getSession(tokenHash: string): Promise<AdminSession | null> {
    return this.sessions.get(tokenHash) ?? null;
  }

  async touchSession(tokenHash: string, nowIso: string): Promise<void> {
    const s = this.sessions.get(tokenHash);
    if (s) s.lastActiveAt = nowIso;
  }

  async updateSessionResign(tokenHash: string, nowIso: string): Promise<void> {
    const s = this.sessions.get(tokenHash);
    if (s) {
      s.lastResignedAt = nowIso;
      s.lastActiveAt = nowIso;
    }
  }

  async revokeSession(tokenHash: string): Promise<void> {
    const s = this.sessions.get(tokenHash);
    if (s) s.revokedAt = new Date().toISOString();
  }

  async listRiskSettings(): Promise<RiskSettingRow[]> {
    return Array.from(this.riskSettings.values()).sort((a, b) => a.key.localeCompare(b.key));
  }

  async proposeRiskSetting(
    key: string,
    proposedValue: unknown,
    proposedBy: string,
  ): Promise<RiskSettingRow> {
    const row = this.riskSettings.get(key);
    if (!row) throw new Error('NOT_FOUND:Risk setting not found');
    const now = new Date().toISOString();
    row.proposedValue = proposedValue;
    row.proposedBy = proposedBy.toLowerCase();
    row.proposedAt = now;
    row.updatedAt = now;
    return { ...row };
  }

  async confirmRiskSetting(key: string, confirmedBy: string): Promise<RiskSettingRow> {
    const row = this.riskSettings.get(key);
    if (!row) throw new Error('NOT_FOUND:Risk setting not found');
    if (row.proposedValue === null || !row.proposedBy) {
      throw new Error('CONFLICT:No pending proposal to confirm');
    }
    if (row.proposedBy.toLowerCase() === confirmedBy.toLowerCase()) {
      throw new Error('FORBIDDEN:A second admin must confirm this risk setting change');
    }
    const now = new Date().toISOString();
    row.currentValue = row.proposedValue;
    row.proposedValue = null;
    row.proposedBy = null;
    row.proposedAt = null;
    row.confirmedBy = confirmedBy.toLowerCase();
    row.confirmedAt = now;
    row.updatedAt = now;
    return { ...row };
  }

  async listRiskPolicyVersions(
    page: number,
    pageSize: number,
  ): Promise<{ rows: RiskPolicyVersion[]; total: number }> {
    const sorted = this.policyVersions.slice().sort((a, b) => b.versionNum - a.versionNum);
    const start = (page - 1) * pageSize;
    return { rows: sorted.slice(start, start + pageSize), total: sorted.length };
  }

  async getRiskPolicyVersion(id: number): Promise<RiskPolicyVersion | null> {
    return this.policyVersions.find((v) => v.id === id) ?? null;
  }

  async getPublishedRiskPolicy(): Promise<RiskPolicyVersion | null> {
    return this.policyVersions.find((v) => v.isPublished) ?? null;
  }

  async createRiskPolicyDraft(input: {
    markdown: string;
    summary: string;
    createdBy: string;
  }): Promise<RiskPolicyVersion> {
    const nextNum = this.policyVersions.reduce((m, v) => Math.max(m, v.versionNum), 0) + 1;
    const ver: RiskPolicyVersion = {
      id: this.seq++,
      versionNum: nextNum,
      markdown: input.markdown,
      summary: input.summary,
      createdBy: input.createdBy.toLowerCase(),
      createdAt: new Date().toISOString(),
      isPublished: false,
      publishedBy: null,
      publishedAt: null,
    };
    this.policyVersions.push(ver);
    return ver;
  }

  async publishRiskPolicyVersion(id: number, publishedBy: string): Promise<RiskPolicyVersion> {
    const ver = this.policyVersions.find((v) => v.id === id);
    if (!ver) throw new Error('NOT_FOUND:Policy version not found');
    if (ver.createdBy.toLowerCase() === publishedBy.toLowerCase()) {
      throw new Error('FORBIDDEN:A second admin must confirm publishing this policy version');
    }
    for (const v of this.policyVersions) {
      v.isPublished = false;
    }
    ver.isPublished = true;
    ver.publishedBy = publishedBy.toLowerCase();
    ver.publishedAt = new Date().toISOString();
    return ver;
  }

  async listIncidents(
    page: number,
    pageSize: number,
  ): Promise<{ rows: IncidentRecord[]; total: number }> {
    const sorted = this.incidents.slice().sort((a, b) => b.id - a.id);
    const start = (page - 1) * pageSize;
    return { rows: sorted.slice(start, start + pageSize), total: sorted.length };
  }

  async createIncident(input: {
    title: string;
    state: IncidentState;
    severity: 'low' | 'medium' | 'high' | 'critical';
    openedBy: string;
    initialStep?: string;
  }): Promise<IncidentRecord> {
    const inc: IncidentRecord = {
      id: this.seq++,
      title: input.title,
      state: input.state,
      severity: input.severity,
      openedBy: input.openedBy.toLowerCase(),
      openedAt: new Date().toISOString(),
      resolvedBy: null,
      resolvedAt: null,
      steps: [],
    };
    if (input.initialStep) {
      inc.steps!.push({
        id: this.seq++,
        incidentId: inc.id,
        author: input.openedBy.toLowerCase(),
        stepNote: input.initialStep,
        createdAt: new Date().toISOString(),
      });
    }
    this.incidents.push(inc);
    return inc;
  }

  async addIncidentStep(input: {
    incidentId: number;
    author: string;
    stepNote: string;
    nextState?: IncidentState;
  }): Promise<IncidentStep> {
    const inc = this.incidents.find((i) => i.id === input.incidentId);
    if (!inc) throw new Error('NOT_FOUND:Incident not found');
    const step: IncidentStep = {
      id: this.seq++,
      incidentId: inc.id,
      author: input.author.toLowerCase(),
      stepNote: input.stepNote,
      createdAt: new Date().toISOString(),
    };
    inc.steps = [...(inc.steps ?? []), step];
    if (input.nextState) {
      inc.state = input.nextState;
      if (input.nextState === 'resolved') {
        inc.resolvedBy = input.author.toLowerCase();
        inc.resolvedAt = new Date().toISOString();
      }
    }
    return step;
  }

  async searchUsers(
    query: string,
    page: number,
    pageSize: number,
  ): Promise<{ rows: ActivitySummaryRow[]; total: number }> {
    const map = new Map<string, { count: number; total: number; last: string | null }>();
    const q = query.trim().toLowerCase();
    for (const r of this.activityRows) {
      const w = r.wallet.toLowerCase();
      if (q && !w.includes(q)) continue;
      const cur = map.get(w) ?? { count: 0, total: 0, last: null };
      cur.count += 1;
      cur.total += Number(r.amount);
      cur.last = !cur.last || r.createdAt > cur.last ? r.createdAt : cur.last;
      map.set(w, cur);
    }
    const all: ActivitySummaryRow[] = Array.from(map.entries()).map(([wallet, s]) => ({
      wallet,
      betCount: s.count,
      totalStakedUsdc: s.total.toFixed(2),
      lastBetAt: s.last,
    }));
    const start = (page - 1) * pageSize;
    return { rows: all.slice(start, start + pageSize), total: all.length };
  }

  async getUserOpsDetail(wallet: string) {
    const norm = wallet.toLowerCase();
    const matching = this.activityRows.filter((r) => r.wallet.toLowerCase() === norm);
    const summary: ActivitySummaryRow | null =
      matching.length > 0
        ? {
            wallet: norm,
            betCount: matching.length,
            totalStakedUsdc: matching.reduce((acc, r) => acc + Number(r.amount), 0).toFixed(2),
            lastBetAt: matching[matching.length - 1].createdAt,
          }
        : null;
    return {
      wallet: norm,
      notes: this.notes.filter((n) => n.wallet === norm).reverse(),
      flags: this.flags.filter((f) => f.wallet === norm).reverse(),
      block: this.blocks.get(norm) ?? null,
      summary,
    };
  }

  async addUserNote(wallet: string, note: string, author: string): Promise<UserNote> {
    const rec: UserNote = {
      id: this.seq++,
      wallet: wallet.toLowerCase(),
      note,
      author: author.toLowerCase(),
      createdAt: new Date().toISOString(),
    };
    this.notes.push(rec);
    return rec;
  }

  async addUserFlag(wallet: string, flag: string, author: string): Promise<UserFlag> {
    const rec: UserFlag = {
      id: this.seq++,
      wallet: wallet.toLowerCase(),
      flag,
      active: true,
      author: author.toLowerCase(),
      createdAt: new Date().toISOString(),
    };
    this.flags.push(rec);
    return rec;
  }

  async setUserBlock(
    wallet: string,
    blocked: boolean,
    reason: string,
    updatedBy: string,
  ): Promise<UserBlock> {
    const rec: UserBlock = {
      wallet: wallet.toLowerCase(),
      blocked,
      reason,
      updatedBy: updatedBy.toLowerCase(),
      updatedAt: new Date().toISOString(),
    };
    this.blocks.set(rec.wallet, rec);
    return rec;
  }

  async appendAudit(input: AppendAuditInput): Promise<AuditEntry> {
    const prevHash =
      this.auditEntries.length > 0
        ? this.auditEntries[this.auditEntries.length - 1].entryHash
        : 'GENESIS';
    const createdAt = new Date().toISOString();
    const clonedOld =
      input.oldValue === undefined || input.oldValue === null
        ? null
        : JSON.parse(JSON.stringify(input.oldValue));
    const clonedNew =
      input.newValue === undefined || input.newValue === null
        ? null
        : JSON.parse(JSON.stringify(input.newValue));
    const entryHash = computeAuditEntryHash({
      prevHash,
      who: input.who,
      role: input.role,
      createdAt,
      action: input.action,
      target: input.target,
      oldValue: clonedOld,
      newValue: clonedNew,
      result: input.result,
    });
    const entry: AuditEntry = {
      id: this.auditEntries.length + 1,
      who: input.who.toLowerCase(),
      role: input.role,
      createdAt,
      action: input.action,
      target: input.target,
      oldValue: clonedOld,
      newValue: clonedNew,
      result: input.result,
      prevHash,
      entryHash,
    };
    this.auditEntries.push(entry);
    return entry;
  }

  async listAudit(params: {
    who?: string;
    action?: string;
    fromDate?: string;
    toDate?: string;
    page: number;
    pageSize: number;
  }): Promise<{ rows: AuditEntry[]; total: number }> {
    let list = this.auditEntries.slice().reverse();
    if (params.who?.trim()) {
      const w = params.who.trim().toLowerCase();
      list = list.filter((e) => e.who === w);
    }
    if (params.action?.trim()) {
      list = list.filter((e) => e.action === params.action!.trim());
    }
    if (params.fromDate?.trim()) {
      const ms = Date.parse(params.fromDate);
      if (!Number.isNaN(ms)) list = list.filter((e) => Date.parse(e.createdAt) >= ms);
    }
    if (params.toDate?.trim()) {
      const ms = Date.parse(params.toDate);
      if (!Number.isNaN(ms)) list = list.filter((e) => Date.parse(e.createdAt) <= ms);
    }
    const start = (params.page - 1) * params.pageSize;
    return { rows: list.slice(start, start + params.pageSize), total: list.length };
  }

  async getAllAuditAsc(): Promise<AuditEntry[]> {
    return this.auditEntries.slice();
  }

  async getIdempotentResponse(key: string, actor: string, method: string, reqPath: string) {
    return this.idempotency.get(`${key}:${actor.toLowerCase()}:${method}:${reqPath}`) ?? null;
  }

  async saveIdempotentResponse(
    key: string,
    actor: string,
    method: string,
    reqPath: string,
    statusCode: number,
    responseBody: unknown,
  ) {
    this.idempotency.set(`${key}:${actor.toLowerCase()}:${method}:${reqPath}`, {
      statusCode,
      responseBody,
    });
  }

  async getWorkerStatus(): Promise<WorkerStatusRecord> {
    return this.workerStatus;
  }

  async getActivityTodayTotals(): Promise<ActivityTodayTotals> {
    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);
    const matching = this.activityRows.filter((r) => Date.parse(r.createdAt) >= startOfDay.getTime());
    return {
      betsToday: matching.length,
      volumeTodayUsdc: matching.reduce((acc, r) => acc + Number(r.amount), 0).toFixed(2),
    };
  }

  async getAnalytics(): Promise<AnalyticsBundle> {
    const byDay = new Map<string, { vol: number; bets: number; wallets: Set<string> }>();
    for (const r of this.activityRows) {
      const day = r.createdAt.slice(0, 10);
      const cur = byDay.get(day) ?? { vol: 0, bets: 0, wallets: new Set<string>() };
      cur.vol += Number(r.amount);
      cur.bets += 1;
      cur.wallets.add(r.wallet.toLowerCase());
      byDay.set(day, cur);
    }
    const rejMap = new Map<string, number>();
    for (const r of this.priceRejections) {
      rejMap.set(r.reason, (rejMap.get(r.reason) ?? 0) + 1);
    }
    return {
      dailyVolume: Array.from(byDay.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([day, d]) => ({
          day,
          volumeUsdc: d.vol.toFixed(2),
          bets: d.bets,
          uniqueWallets: d.wallets.size,
        })),
      priceRejectionsByReason: Array.from(rejMap.entries()).map(([reason, total]) => ({
        reason,
        total,
      })),
    };
  }
}
