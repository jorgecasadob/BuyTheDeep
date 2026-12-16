-- v0.7.2: versioned risk acknowledgement, optional sex and profile editing.
-- Apply after 001_country.sql and 002_trading_log.sql, before deploying v0.7.2.
-- Existing accounts/trades are retained; nobody is accepted or categorised automatically.
begin;

create table if not exists public.risk_disclaimer_acceptances (
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  version text not null,
  accepted_at timestamptz not null default now(),
  primary key (user_id, version)
);

alter table public.risk_disclaimer_acceptances enable row level security;
revoke all on public.risk_disclaimer_acceptances from public, anon, authenticated;
grant select on public.risk_disclaimer_acceptances to authenticated;
grant insert (version) on public.risk_disclaimer_acceptances to authenticated;
-- Clients cannot supply another user's ID or a timestamp, or change/delete an existing record.
drop policy if exists "Read own risk acceptance" on public.risk_disclaimer_acceptances;
create policy "Read own risk acceptance" on public.risk_disclaimer_acceptances
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Record current risk acceptance" on public.risk_disclaimer_acceptances;
create policy "Record current risk acceptance" on public.risk_disclaimer_acceptances
  for insert to authenticated with check (
    (select auth.uid()) = user_id and version = '2026-12-16.1'
  );

alter table public.profiles add column if not exists sex text;
alter table public.profiles drop constraint if exists buy_profile_sex_check;
alter table public.profiles add constraint buy_profile_sex_check check (sex in ('male', 'female'));
-- Existing owner-only profile UPDATE policy from 001_country.sql applies.
-- Users may edit their own profile within the existing database constraints.
-- No permission to alter the account ID or created_at, or write another user's row.
grant update (sex) on public.profiles to authenticated;
grant update (first_name, last_name, username, age) on public.profiles to authenticated;

create or replace function public.create_buy_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  selected_country text := upper(btrim(new.raw_user_meta_data ->> 'country_code'));
  selected_sex text := nullif(new.raw_user_meta_data ->> 'sex', '');
begin
  if selected_country is null or selected_country = '' then
    raise exception 'Country of residence is required';
  end if;
  insert into public.profiles (id, first_name, last_name, age, username, country_code, sex)
  values (
    new.id,
    btrim(new.raw_user_meta_data ->> 'first_name'),
    btrim(new.raw_user_meta_data ->> 'last_name'),
    (new.raw_user_meta_data ->> 'age')::smallint,
    lower(btrim(new.raw_user_meta_data ->> 'username')),
    selected_country,
    selected_sex
  );
  return new;
end;
$$;
revoke all on function public.create_buy_profile() from public, anon, authenticated;

-- Private internal counts, not a public analytics endpoint. Do not expose buy_admin via the Data API.
create schema if not exists buy_admin;
revoke all on schema buy_admin from public, anon, authenticated;
create or replace view buy_admin.audience_by_sex as
  select count(*) as total_profiles,
         count(*) filter (where sex = 'male') as male_profiles,
         count(*) filter (where sex = 'female') as female_profiles,
         count(*) filter (where sex is null) as not_provided
  from public.profiles;
revoke all on buy_admin.audience_by_sex from public, anon, authenticated;

commit;
