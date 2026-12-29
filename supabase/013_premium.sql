-- Run once after 012. Keep the final result private in Render as BUY_BILLING_SECRET.
begin;
create table buy_admin.billing_config (
  singleton boolean primary key default true check(singleton),
  digest bytea not null
);
create table buy_admin.premium (
  person uuid primary key references auth.users(id) on delete cascade,
  customer text unique check (customer ~ '^cus_[a-zA-Z0-9]+$'),
  trial_end timestamptz not null,
  verified_until timestamptz
);
alter table buy_admin.premium enable row level security;
alter table buy_admin.billing_config enable row level security;
revoke all on buy_admin.premium,buy_admin.billing_config from public,anon,authenticated;

-- Preserve the existing invitation predicate for all confirmed invited testers.
create function buy_admin.invited() returns boolean language sql stable security definer
set search_path='' as $$
  select exists(select from buy_admin.beta_invitations i join auth.users u on u.id=i.claimed_by
    where u.id=auth.uid() and i.revoked_at is null and u.email_confirmed_at is not null);
$$;
revoke all on function buy_admin.invited() from public,anon,authenticated;

-- This predicate also protects direct portfolio RPC calls and the journal policy.
create or replace function public.buy_beta_has_access() returns boolean language sql stable
security definer set search_path='' as $$
  select buy_admin.invited() or exists(
    select from buy_admin.premium p join auth.users u on u.id=p.person
    join buy_admin.applications a on a.applicant=p.person
    where p.person=auth.uid() and u.email_confirmed_at is not null and a.approved is null
      and greatest(p.trial_end,p.verified_until)>now()
      and not exists(select from buy_admin.beta_invitations where claimed_by=p.person)
  );
$$;

-- Server proof and a confirmed caller are both required. Clients cannot select another user.
create function public.buy_billing(proof text, operation text default 'read',
  stripe_customer text default null, period_end bigint default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who uuid := auth.uid();
  entry buy_admin.premium;
begin
  if who is null or not exists(select from buy_admin.billing_config
     where digest=sha256(convert_to(proof,'UTF8'))) then raise insufficient_privilege; end if;
  if buy_admin.invited() then return '{"state":"invited"}'::jsonb; end if;
  if exists(select from buy_admin.beta_invitations where claimed_by=who)
     or not exists(select from buy_admin.applications a join auth.users u on u.id=a.applicant
        where u.id=who and u.email_confirmed_at is not null and a.approved is null)
     then return '{"state":"blocked"}'::jsonb; end if;
  if operation='trial' then
    insert into buy_admin.premium(person,trial_end) values(who,now()+interval '24 hours')
    on conflict(person) do nothing;
  elsif operation='bind' then
    update buy_admin.premium set customer=stripe_customer where person=who and customer is null;
  elsif operation='sync' then
    update buy_admin.premium set verified_until=case when period_end is not null
      then least(to_timestamp(period_end),now()+interval '5 minutes') end
      where person=who and customer=stripe_customer;
    if not found then raise insufficient_privilege; end if;
  elsif operation <> 'read' then raise insufficient_privilege;
  end if;
  select * into entry from buy_admin.premium where person=who;
  return jsonb_build_object('customer',entry.customer,'state',case
    when entry.verified_until>now() then 'paid'
    when entry.trial_end>now() then 'trial'
    when entry.trial_end is null then 'eligible'
    else 'locked' end,'trialEnd',entry.trial_end);
end $$;
revoke all on function public.buy_billing(text,text,text,bigint) from public,anon;
grant execute on function public.buy_billing(text,text,text,bigint) to authenticated;
with generated as materialized (
  select replace(gen_random_uuid()::text || gen_random_uuid()::text,'-','') as secret
), saved as (
  insert into buy_admin.billing_config(digest) select sha256(convert_to(secret,'UTF8')) from generated returning singleton
) select secret as buy_billing_secret from generated,saved;
commit;
