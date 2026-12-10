-- 0017_monthly_top_startups.sql
-- Table: monthly_top_startups
-- Admin-curated monthly Top 10 startups (previous month leaderboard on home page).
-- Self-contained and idempotent / re-runnable.

create table if not exists public.monthly_top_startups (
  id uuid primary key default gen_random_uuid(),
  month date not null,                                  -- first day of the month, e.g. 2026-11-01
  rank smallint not null check (rank between 1 and 10),
  startup_id uuid not null references public.startups(id) on delete cascade,
  chosen_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (month, rank),
  unique (month, startup_id)
);

-- Index for ordered lookup by month and rank
create index if not exists idx_monthly_top_startups_month_rank
  on public.monthly_top_startups (month, rank);

-- Enable Row Level Security
alter table public.monthly_top_startups enable row level security;

-- Public read policy: anon and authenticated may SELECT only rows whose startup is approved and not a sample
drop policy if exists "monthly_top_startups_select_public" on public.monthly_top_startups;
create policy "monthly_top_startups_select_public"
  on public.monthly_top_startups
  for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.startups s
      where s.id = monthly_top_startups.startup_id
        and s.status = 'approved'
        and s.is_sample = false
    )
  );

-- Restrict write privileges: nobody except the service/server connection can INSERT/UPDATE/DELETE
revoke all on public.monthly_top_startups from public, anon, authenticated;
grant select on public.monthly_top_startups to anon, authenticated;
