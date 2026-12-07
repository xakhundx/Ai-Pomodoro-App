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

-- 4. Cross-Device User Feedback & Survey Inbox Table (Guest + Signed-In Users)
create table if not exists public.focus_feedback (
  id text primary key,
  type text not null default 'feedback',
  nickname text not null,
  contact_email text not null default 'Guest (No Email)',
  is_guest boolean not null default true,
  rating integer,
  favorite_theme text,
  feature_request text,
  message text not null,
  active_theme text,
  source_host text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_focus_feedback_created_at
  on public.focus_feedback (created_at desc);

alter table public.focus_feedback enable row level security;

-- Allow any visitor (including Guests on any device) to submit feedback
drop policy if exists "Allow anon feedback insert" on public.focus_feedback;
create policy "Allow anon feedback insert" on public.focus_feedback
  for insert with check (true);

-- Direct GitHub Pages Admin Inbox read & mark-read policies.
-- Security Tip: If you deploy Vercel /api/feedback with SUPABASE_SERVICE_ROLE_KEY + ADMIN_INBOX_SECRET,
-- you can change `using (true)` below to `using (false)` so reads/updates go strictly through your server!
drop policy if exists "Allow feedback inbox read" on public.focus_feedback;
create policy "Allow feedback inbox read" on public.focus_feedback
  for select using (true);

drop policy if exists "Allow feedback inbox mark read" on public.focus_feedback;
create policy "Allow feedback inbox mark read" on public.focus_feedback
  for update using (true) with check (true);
