create table if not exists activity (
  id uuid primary key default gen_random_uuid(),
  wallet text not null,
  round_id int not null,
  asset_id int not null default 1,
  side text not null,
  amount numeric not null,
  tx_hash text not null,
  created_at timestamptz default now()
);

alter table activity add column if not exists asset_id int;

alter table activity enable row level security;

create policy "anyone can read" on activity for select using (true);
create policy "anyone can insert" on activity for insert with check (true);

alter publication supabase_realtime add table activity;
