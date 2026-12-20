-- Run after 005 and 006 while registration is paused.
-- Only future signups use the updated policy. Existing receipts stay unchanged.
begin;
do $$
begin
  if public.buy_signup_v2_ready() is not true then
    raise exception 'Check signup migrations 004 and 005 before continuing';
  end if;
end $$;

create or replace function buy_admin.record_signup()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  docs jsonb := new.raw_user_meta_data -> 'acknowledgements';
begin
  if docs is distinct from '{"policies":"2026-12-20.1","agreement":"2026-12-18.1","risk":"2026-12-16.1"}'::jsonb then
    raise exception 'Current signup acknowledgements required';
  end if;
  insert into buy_admin.signup_receipts(user_id, documents) values (new.id, docs);
  insert into public.risk_disclaimer_acceptances(user_id, version) values (new.id, docs->>'risk');
  return new;
end $$;
revoke all on function buy_admin.record_signup() from public, anon, authenticated;

commit;
select public.buy_signup_v2_ready() as signup_ready,
       position('"policies":"2026-12-20.1"' in
         pg_get_functiondef('buy_admin.record_signup()'::regprocedure)) > 0 as policy_updated;
