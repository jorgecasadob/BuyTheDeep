-- v0.7.1: private, self-reported trading journal and internal outcome summaries.
-- Apply AFTER schema.sql and 001_country.sql. No existing records are changed.
begin;

create table if not exists public.trading_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  symbol text not null check (symbol ~ '^[A-Z][A-Z0-9.-]{0,14}$'),
  opened_on date not null check (opened_on >= date '1900-01-01' and opened_on <= current_date + 1),
  closed_on date,
  return_pct numeric(10,4),
  origin text not null default 'manual' check (origin in ('manual', 'scanner', 'research')),
  practice boolean not null default true,
  share_outcome boolean not null default false,
  created_at timestamptz not null default now(),
  -- Open records have neither a close date nor a reported return.
  constraint trading_log_close_pair check (
    (closed_on is null and return_pct is null)
    or (closed_on is not null and return_pct is not null
      and closed_on >= opened_on and closed_on <= current_date + 1
      and return_pct between -100 and 100000)
  ),
  constraint trading_log_practice_exclusion check (
    (not practice or not share_outcome)
    and (symbol !~ '^DEMO[0-9]{2}$' or practice)
  )
);
create index if not exists trading_log_user_created_idx on public.trading_log (user_id, created_at desc, id desc);

alter table public.trading_log enable row level security;
revoke all on public.trading_log from public, anon, authenticated;
grant select, delete on public.trading_log to authenticated;
grant insert (symbol, opened_on, origin, practice, share_outcome) on public.trading_log to authenticated;
grant update (opened_on, closed_on, return_pct, share_outcome) on public.trading_log to authenticated;

drop policy if exists "Read own trading log" on public.trading_log;
create policy "Read own trading log" on public.trading_log
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Insert own trading log" on public.trading_log;
create policy "Insert own trading log" on public.trading_log
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Update own trading log" on public.trading_log;
create policy "Update own trading log" on public.trading_log
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists "Delete own trading log" on public.trading_log;
create policy "Delete own trading log" on public.trading_log
  for delete to authenticated using ((select auth.uid()) = user_id);

-- These views are for the project administrator in the SQL Editor ONLY.
-- Do not expose buy_admin via the Data API or grant access to app users.
-- Thresholded, opt-in self-reported closed ACTUAL positions, not broker-verified
-- returns, independent evidence of strategy effectiveness or anonymous data.
create schema if not exists buy_admin;
revoke all on schema buy_admin from public, anon, authenticated;
create or replace view buy_admin.trade_outcomes_by_symbol as
  select
    symbol,
    count(*) as closed_positions,
    count(distinct user_id) as reporting_users,
    count(*) filter (where return_pct > 0) as positive_positions,
    count(*) filter (where return_pct = 0) as flat_positions,
    count(*) filter (where return_pct < 0) as negative_positions,
    round(100.0 * count(*) filter (where return_pct > 0) / count(*), 2) as positive_close_pct,
    round(avg(return_pct), 2) as mean_reported_return_pct,
    round((percentile_cont(0.5) within group (order by return_pct))::numeric, 2) as median_reported_return_pct,
    round(avg(closed_on - opened_on), 1) as average_holding_days
  from public.trading_log
  where not practice and share_outcome and closed_on is not null
  group by symbol
  having count(distinct user_id) >= 5;

create or replace view buy_admin.trade_outcomes_by_origin as
  select
    origin,
    count(*) as closed_positions,
    count(distinct user_id) as reporting_users,
    count(*) filter (where return_pct > 0) as positive_positions,
    count(*) filter (where return_pct = 0) as flat_positions,
    count(*) filter (where return_pct < 0) as negative_positions,
    round(100.0 * count(*) filter (where return_pct > 0) / count(*), 2) as positive_close_pct,
    round(avg(return_pct), 2) as mean_reported_return_pct,
    round((percentile_cont(0.5) within group (order by return_pct))::numeric, 2) as median_reported_return_pct,
    round(avg(closed_on - opened_on), 1) as average_holding_days
  from public.trading_log
  where not practice and share_outcome and closed_on is not null
  group by origin
  having count(distinct user_id) >= 5;

revoke all on buy_admin.trade_outcomes_by_symbol, buy_admin.trade_outcomes_by_origin
  from public, anon, authenticated;
commit;
