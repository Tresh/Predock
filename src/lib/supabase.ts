import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import type { ActivityRow } from './constants';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

let client: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!client) {
    client = createClient(supabaseUrl, supabaseAnonKey, {
      realtime: {
        params: { eventsPerSecond: 10 },
      },
    });
  }
  return client;
}

export async function fetchRecentActivity(): Promise<ActivityRow[]> {
  const sb = getSupabaseClient();
  if (!sb) return [];

  const { data, error } = await sb
    .from('activity')
    .select('id, wallet, round_id, asset_id, side, amount, tx_hash, created_at')
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    throw new Error(error.message);
  }

  // Newest at the bottom for chat-style feed; ignore $0 rows
  return ((data ?? []) as ActivityRow[])
    .filter((row) => Number(row.amount) > 0)
    .reverse();
}

export function subscribeToActivity(
  onInsert: (row: ActivityRow) => void,
): () => void {
  const sb = getSupabaseClient();
  if (!sb) return () => {};

  const channel: RealtimeChannel = sb
    .channel('predock-activity-feed')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'activity' },
      (payload) => {
        if (payload.new) {
          const row = payload.new as ActivityRow;
          if (Number(row.amount) > 0) {
            onInsert(row);
          }
        }
      },
    )
    .subscribe();

  return () => {
    void sb.removeChannel(channel);
  };
}

export async function insertActivityRow(input: {
  wallet: string;
  round_id: number;
  asset_id: number;
  side: 'UP' | 'DOWN';
  amount: number;
  tx_hash: string;
}): Promise<ActivityRow | null> {
  if (!(input.amount > 0)) return null;
  const sb = getSupabaseClient();
  if (!sb) return null;

  const { data, error } = await sb
    .from('activity')
    .insert({
      wallet: input.wallet,
      round_id: input.round_id,
      asset_id: input.asset_id,
      side: input.side,
      amount: input.amount,
      tx_hash: input.tx_hash,
    })
    .select('id, wallet, round_id, asset_id, side, amount, tx_hash, created_at')
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return data as ActivityRow;
}
