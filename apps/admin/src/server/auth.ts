import crypto from 'node:crypto';
import { verifyMessage } from 'viem';

export const ADMIN_CHAIN_ID = 8453 as const;
export const NONCE_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const SESSION_IDLE_MS = 30 * 60 * 1000; // 30 minutes
export const SESSION_MAX_MS = 8 * 60 * 60 * 1000; // 8 hours
export const RESIGN_FRESH_MS = 5 * 60 * 1000; // 5 minutes for sensitive confirm
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateOpaqueToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function generateNonce(): string {
  return crypto.randomBytes(16).toString('hex');
}

export function buildSiweMessage(params: {
  domain: string;
  address: string;
  nonce: string;
  issuedAt: string;
  expiresAt: string;
  purpose?: 'signin' | 'resign';
}): string {
  const actionLine =
    params.purpose === 'resign'
      ? 'Re-authenticate to confirm a sensitive PREDOCK risk setting change.'
      : 'Sign in to the PREDOCK Operations Admin Panel.';

  return [
    `${params.domain} wants you to sign in with your Ethereum account:`,
    params.address,
    '',
    actionLine,
    '',
    `URI: https://${params.domain}`,
    'Version: 1',
    `Chain ID: ${ADMIN_CHAIN_ID}`,
    `Nonce: ${params.nonce}`,
    `Issued At: ${params.issuedAt}`,
    `Expiration Time: ${params.expiresAt}`,
  ].join('\n');
}

export interface SignatureVerifier {
  verify: (params: {
    address: `0x${string}`;
    message: string;
    signature: `0x${string}`;
  }) => Promise<boolean>;
}

export const defaultSignatureVerifier: SignatureVerifier = {
  async verify({ address, message, signature }) {
    try {
      return await verifyMessage({ address, message, signature });
    } catch {
      return false;
    }
  },
};

export function isSessionExpired(
  session: { lastActiveAt: string; expiresAt: string; revokedAt: string | null },
  nowMs: number,
): boolean {
  if (session.revokedAt) return true;
  if (nowMs >= Date.parse(session.expiresAt)) return true;
  if (nowMs - Date.parse(session.lastActiveAt) >= SESSION_IDLE_MS) return true;
  return false;
}

export function isResignFresh(lastResignedAt: string, nowMs: number): boolean {
  const ts = Date.parse(lastResignedAt);
  if (Number.isNaN(ts)) return false;
  return nowMs - ts <= RESIGN_FRESH_MS;
}
