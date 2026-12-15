import crypto from 'node:crypto';
import type { AuditEntry } from './types.js';

function canonicalize(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map((v) => canonicalize(v)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalize(obj[k])}`).join(',')}}`;
}

export function buildAuditHashInput(input: {
  prevHash: string;
  who: string;
  role: string;
  createdAt: string;
  action: string;
  target: string;
  oldValue: unknown;
  newValue: unknown;
  result: string;
}): string {
  const createdAtIso = new Date(input.createdAt).toISOString();
  const oldJson =
    input.oldValue === null || input.oldValue === undefined ? '' : canonicalize(input.oldValue);
  const newJson =
    input.newValue === null || input.newValue === undefined ? '' : canonicalize(input.newValue);

  return JSON.stringify([
    createdAtIso,
    input.who.toLowerCase(),
    input.role,
    input.action,
    input.target,
    oldJson,
    newJson,
    input.result,
    input.prevHash,
  ]);
}

export function computeAuditEntryHash(input: {
  prevHash: string;
  who: string;
  role: string;
  createdAt: string;
  action: string;
  target: string;
  oldValue: unknown;
  newValue: unknown;
  result: string;
}): string {
  const payload = buildAuditHashInput(input);
  return crypto.createHash('sha256').update(payload).digest('hex');
}

export function verifyAuditChain(entriesAsc: ReadonlyArray<AuditEntry>): {
  status: 'intact' | number;
  intact: boolean;
  checkedCount: number;
  mismatchId: number | null;
  reason: string | null;
} {
  let expectedPrev = 'GENESIS';
  for (const entry of entriesAsc) {
    if (entry.prevHash !== expectedPrev) {
      return {
        status: entry.id,
        intact: false,
        checkedCount: entriesAsc.length,
        mismatchId: entry.id,
        reason: `Broken prevHash link at audit entry #${entry.id}`,
      };
    }

    const expectedHash = computeAuditEntryHash({
      prevHash: entry.prevHash,
      who: entry.who,
      role: entry.role,
      createdAt: entry.createdAt,
      action: entry.action,
      target: entry.target,
      oldValue: entry.oldValue,
      newValue: entry.newValue,
      result: entry.result,
    });

    if (entry.entryHash !== expectedHash) {
      return {
        status: entry.id,
        intact: false,
        checkedCount: entriesAsc.length,
        mismatchId: entry.id,
        reason: `Hash mismatch at audit entry #${entry.id}`,
      };
    }

    expectedPrev = entry.entryHash;
  }

  return {
    status: 'intact',
    intact: true,
    checkedCount: entriesAsc.length,
    mismatchId: null,
    reason: null,
  };
}

function csvCell(raw: unknown): string {
  const str =
    raw === null || raw === undefined
      ? ''
      : typeof raw === 'string'
        ? raw
        : JSON.stringify(raw);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function formatAuditCsv(entries: ReadonlyArray<AuditEntry>): string {
  const header = [
    'id',
    'created_at',
    'who',
    'role',
    'action',
    'target',
    'old_value',
    'new_value',
    'result',
    'prev_hash',
    'entry_hash',
  ].join(',');

  const lines = entries.map((e) =>
    [
      csvCell(e.id),
      csvCell(e.createdAt),
      csvCell(e.who),
      csvCell(e.role),
      csvCell(e.action),
      csvCell(e.target),
      csvCell(e.oldValue),
      csvCell(e.newValue),
      csvCell(e.result),
      csvCell(e.prevHash),
      csvCell(e.entryHash),
    ].join(','),
  );

  return [header, ...lines].join('\n');
}

export interface DiffLine {
  type: 'context' | 'added' | 'removed';
  text: string;
}

export function computeLineDiff(beforeText: string, afterText: string): DiffLine[] {
  const a = beforeText.split('\n');
  const b = afterText.split('\n');
  const m = a.length;
  const n = b.length;

  // LCS matrix for concise policy markdown diffs
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0),
  );
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      dp[i][j] =
        a[i] === b[j]
          ? 1 + dp[i + 1][j + 1]
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      out.push({ type: 'context', text: a[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ type: 'removed', text: a[i] });
      i += 1;
    } else {
      out.push({ type: 'added', text: b[j] });
      j += 1;
    }
  }
  while (i < m) {
    out.push({ type: 'removed', text: a[i] });
    i += 1;
  }
  while (j < n) {
    out.push({ type: 'added', text: b[j] });
    j += 1;
  }
  return out;
}
