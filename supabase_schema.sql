-- Focus Arena: Free Cross-Device Cloud Sync & Real-Time Active Users Schema (Supabase)
-- Paste this into Supabase Dashboard -> SQL Editor -> Run (takes 10 seconds!)

-- 1. Username + Sync PIN Cross-Device Progress Table (NO emails stored!)
create table if not exists public.focus_profiles (
  account_key text primary key,
  username text not null,
  payload jsonb not null,
  updated_at timestamptz default now()
);

-- 2. Real-Time Active Users Heartbeat Table (only users seen in last 90 seconds count as online!)
create table if not exists public.focus_presence (
  visitor_id text primary key,
  username text not null,
  active_theme text default 'Dragon Ball',
  is_focusing boolean default false,
  last_seen_at timestamptz default now()
);

-- Enable Row Level Security with open anon policies keyed by visitor_id / hashed account_key
alter table public.focus_profiles enable row level security;
alter table public.focus_presence enable row level security;

create policy "Allow anon profile sync" on public.focus_profiles
  for all using (true) with check (true);

create policy "Allow anon live presence" on public.focus_presence
  for all using (true) with check (true);
