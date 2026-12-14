export type AdminRole = 'viewer' | 'editor' | 'admin';

export interface AdminAccount {
  id: string;
  address: string;
  role: AdminRole;
  label: string;
  active: boolean;
  createdAt: string;
  createdBy: string | null;
  lastSignInAt: string | null;
}

export interface AdminProposal {
  id: string;
  action: 'add' | 'remove' | 'role';
  targetAddress: string;
  targetRole: AdminRole | null;
  targetLabel: string;
  proposedBy: string;
  proposedAt: string;
  status: 'pending' | 'confirmed' | 'rejected';
  confirmedBy: string | null;
  confirmedAt: string | null;
}

export interface AdminSession {
  tokenHash: string;
  address: string;
  role: AdminRole;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
  lastResignedAt: string;
  revokedAt: string | null;
}

export interface AuthNonceRecord {
  nonce: string;
  address: string;
  domain: string;
  expiresAt: string;
  usedAt: string | null;
}

export interface RateLimitRecord {
  address: string;
  failedCount: number;
  firstFailedAt: string | null;
  lockedUntil: string | null;
}

export interface RiskSettingRow {
  key: string;
  label: string;
  unit: string;
  currentValue: unknown;
  proposedValue: unknown | null;
  proposedBy: string | null;
  proposedAt: string | null;
  confirmedBy: string | null;
  confirmedAt: string | null;
  updatedAt: string;
}

export interface RiskPolicyVersion {
  id: number;
  versionNum: number;
  markdown: string;
  summary: string;
  createdBy: string;
  createdAt: string;
  isPublished: boolean;
  publishedBy: string | null;
  publishedAt: string | null;
}

export type IncidentState = 'normal' | 'paused' | 'investigating' | 'resolved';

export interface IncidentStep {
  id: number;
  incidentId: number;
  author: string;
  stepNote: string;
  createdAt: string;
}

export interface IncidentRecord {
  id: number;
  title: string;
  state: IncidentState;
  severity: 'low' | 'medium' | 'high' | 'critical';
  openedBy: string;
  openedAt: string;
  resolvedBy: string | null;
  resolvedAt: string | null;
  steps?: IncidentStep[];
}

export interface UserNote {
  id: number;
  wallet: string;
  note: string;
  author: string;
  createdAt: string;
}

export interface UserFlag {
  id: number;
  wallet: string;
  flag: string;
  active: boolean;
  author: string;
  createdAt: string;
}

export interface UserBlock {
  wallet: string;
  blocked: boolean;
  reason: string;
  updatedBy: string;
  updatedAt: string;
}

export interface AuditEntry {
  id: number;
  who: string;
  role: string;
  createdAt: string;
  action: string;
  target: string;
  oldValue: unknown;
  newValue: unknown;
  result: string;
  prevHash: string;
  entryHash: string;
}

export interface WorkerStatusRecord {
  lastTickAt: string | null;
  keeperAddress: string | null;
  keeperBalanceWei: string | null;
  notes: string | null;
}

export interface PriceRejectionRecord {
  id: number;
  assetId: number;
  roundId: number | null;
  reason: string;
  rejectedAt: string;
}

export interface SafeCallPayload {
  title: string;
  to: string;
  value: string;
  data: string;
  summary: string;
  safeUrl: string | null;
}

export interface ActivitySummaryRow {
  wallet: string;
  betCount: number;
  totalStakedUsdc: string;
  lastBetAt: string | null;
}

export interface UserClaimsSummary {
  rpcConfigured: boolean;
  scannedRounds: number;
  claimedCount: number;
  claimableCount: number;
}
