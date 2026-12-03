-- Focus Arena: Cross-Device Cloud Sync, Real-Time Active Users & Pro Entitlements Schema (Supabase)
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

-- 3. Verified Stripe Pro Subscriptions Table (written ONLY by server-side /api/stripe-webhook via service_role!)
create table if not exists public.pro_subscriptions (
  email text primary key,
  stripe_customer_id text,
  stripe_subscription_id text,
  visitor_id text,
  plan text default 'monthly',
  status text not null default 'active',
  current_period_end timestamptz,
  updated_at timestamptz default now()
);

-- Enable Row Level Security
alter table public.focus_profiles enable row level security;
alter table public.focus_presence enable row level security;
alter table public.pro_subscriptions enable row level security;

-- Open anon policies for username-based sync & presence
drop policy if exists "Allow anon profile sync" on public.focus_profiles;
create policy "Allow anon profile sync" on public.focus_profiles
  for all using (true) with check (true);

drop policy if exists "Allow anon live presence" on public.focus_presence;
create policy "Allow anon live presence" on public.focus_presence
  for all using (true) with check (true);

-- Strict RLS on pro_subscriptions: NO anon read or write! Only server-side service_role key can manage Pro status.
drop policy if exists "Deny anon access to pro_subscriptions" on public.pro_subscriptions;
create policy "Deny anon access to pro_subscriptions" on public.pro_subscriptions
  for all using (false) with check (false);
