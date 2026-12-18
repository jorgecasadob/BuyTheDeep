-- Apply after 004. Older signup clients will be rejected. Existing accounts are unchanged.
begin;
create table if not exists buy_admin.signup_receipts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  documents jsonb not null,
  recorded_at timestamptz not null default now()
);
alter table buy_admin.signup_receipts enable row level security;
revoke all on buy_admin.signup_receipts from public, anon, authenticated;

-- Capture the declaration once. Later edits to user metadata cannot rewrite this record.
create or replace function buy_admin.record_signup()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  docs jsonb := new.raw_user_meta_data -> 'acknowledgements';
begin
  if docs is distinct from '{"policies":"2026-12-18.1","agreement":"2026-12-18.1","risk":"2026-12-16.1"}'::jsonb then
    raise exception 'Current signup acknowledgements required';
  end if;
  insert into buy_admin.signup_receipts(user_id, documents) values (new.id, docs);
  insert into public.risk_disclaimer_acceptances(user_id, version) values (new.id, docs->>'risk');
  return new;
end $$;
revoke all on function buy_admin.record_signup() from public, anon, authenticated;
-- AFTER triggers execute alphabetically. The profile and invitation triggers run first.
do $$
begin
  if not exists (select from pg_catalog.pg_trigger where tgrelid='auth.users'::regclass
                 and tgname='on_buy_signup_receipt') then
    create trigger on_buy_signup_receipt after insert on auth.users
      for each row execute function buy_admin.record_signup();
  end if;
end $$;

create or replace function public.buy_signup_v2_ready()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.buy_beta_signup_ready() and exists (
    select from pg_catalog.pg_trigger where tgrelid='auth.users'::regclass
    and tgname='on_buy_signup_receipt' and tgenabled in ('O','A')
    and tgfoid='buy_admin.record_signup()'::regprocedure
  );
$$;
revoke all on function public.buy_signup_v2_ready() from public, anon, authenticated;
grant execute on function public.buy_signup_v2_ready() to anon, authenticated;
commit;
select public.buy_signup_v2_ready() as signup_ready;
