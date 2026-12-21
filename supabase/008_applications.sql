-- Pause new Auth signups during rollout. The application queue starts disabled.
begin;
create table buy_admin.review_config (
  singleton boolean primary key default true check(singleton),
  reviewer uuid not null references auth.users(id) on delete cascade,
  accepting boolean not null default false
);
create table buy_admin.applications (
  applicant uuid primary key references auth.users(id) on delete cascade,
  address text not null unique,
  lang text not null check(lang in ('en','es')),
  submitted timestamptz not null default now(),
  approved timestamptz,
  sending timestamptz,
  welcomed timestamptz
);
alter table buy_admin.review_config enable row level security;
alter table buy_admin.applications enable row level security;
revoke all on buy_admin.review_config, buy_admin.applications from public, anon, authenticated;

-- Pre-approved guests retain their normal flow. Never convert a revoked, expired
-- or previously claimed invitation into a fresh application.
create or replace function buy_admin.claim_beta_invitation()
returns trigger language plpgsql security definer set search_path='' as $$
declare address_key text := lower(btrim(new.email));
begin
  update buy_admin.beta_invitations set claimed_by=new.id, claimed_at=now()
    where email=address_key and claimed_by is null and revoked_at is null and claim_before>now();
  if found then return new; end if;
  if not exists(select from buy_admin.review_config where accepting)
     or exists(select from buy_admin.beta_invitations where email=address_key)
     or (new.raw_user_meta_data->>'application') is distinct from 'v1'
     or new.raw_app_meta_data->>'provider' is distinct from 'email'
     or address_key !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
     or char_length(address_key)>254 then
    raise exception 'An active private beta invitation is required';
  end if;
  insert into buy_admin.applications(applicant,address,lang)
    values(new.id,address_key,case when new.raw_user_meta_data->>'language'='es' then 'es' else 'en' end);
  return new;
end $$;

-- Pending accounts may verify their own profile but cannot use the journal directly.
create function public.buy_journal_allowed() returns boolean language sql stable
security definer set search_path='' as $$
  select not exists(select from buy_admin.applications where applicant=auth.uid())
         or public.buy_beta_has_access();
$$;
revoke all on function public.buy_journal_allowed() from public,anon;
grant execute on function public.buy_journal_allowed() to authenticated;
create policy beta_journal_access on public.trading_log as restrictive for all to authenticated
  using ((select public.buy_journal_allowed())) with check ((select public.buy_journal_allowed()));

create function public.buy_review_open() returns boolean language sql stable
security definer set search_path='' as $$
  select exists(select from buy_admin.review_config where accepting) and public.buy_signup_v2_ready();
$$;
revoke all on function public.buy_review_open() from public;
grant execute on function public.buy_review_open() to anon,authenticated;

create function public.buy_review_pending() returns boolean language sql stable
security definer set search_path='' as $$
  select exists(select from buy_admin.applications where applicant=auth.uid() and approved is null);
$$;
revoke all on function public.buy_review_pending() from public,anon;
grant execute on function public.buy_review_pending() to authenticated;

-- The verified reviewer is pinned by UUID in a private table, never by client metadata.
create function public.buy_review(action text, person uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare item buy_admin.applications%rowtype;
begin
  if not exists(select from buy_admin.review_config c join auth.users u on u.id=c.reviewer
                where c.reviewer=auth.uid() and u.email_confirmed_at is not null) then
    raise insufficient_privilege;
  end if;
  if action='list' then
    return coalesce((select jsonb_agg(jsonb_build_object('id',a.applicant,'email',a.address,
      'name',p.first_name||' '||p.last_name,'approved',a.approved is not null) order by a.submitted)
      from buy_admin.applications a join auth.users u on u.id=a.applicant
      join public.profiles p on p.id=a.applicant
      where a.welcomed is null and u.email_confirmed_at is not null and lower(u.email)=a.address
      and (a.approved is null or exists(select from buy_admin.beta_invitations i
        where i.claimed_by=a.applicant and i.revoked_at is null))), '[]'::jsonb);
  end if;
  select a.* into strict item from buy_admin.applications a join auth.users u on a.applicant=u.id
    where a.applicant=person and lower(u.email)=a.address and u.email_confirmed_at is not null
      and a.welcomed is null for update of a,u;
  if action='approve' and item.approved is null then
    insert into buy_admin.beta_invitations(email,claimed_by,claimed_at) values(item.address,person,now());
    update buy_admin.applications set approved=now(),sending=now() where applicant=person;
  elsif action in ('retry','sent') and item.approved is not null and exists(
    select from buy_admin.beta_invitations where claimed_by=person and revoked_at is null) then
    if action='sent' then
      update buy_admin.applications set welcomed=now() where applicant=person;
      return 'true'::jsonb;
    end if;
    if item.sending>now()-interval '2 minutes' then raise exception 'Wait before retry'; end if;
    update buy_admin.applications set sending=now() where applicant=person;
  else
    raise exception 'Invalid transition';
  end if;
  return jsonb_build_object('email',item.address,'lang',item.lang);
end $$;
revoke all on function public.buy_review(text,uuid) from public,anon;
grant execute on function public.buy_review(text,uuid) to authenticated;
create or replace function buy_admin.record_signup()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  docs jsonb := new.raw_user_meta_data -> 'acknowledgements';
begin
  if docs is distinct from '{"policies":"2026-12-21.1","agreement":"2026-12-18.1","risk":"2026-12-16.1"}'::jsonb then
    raise exception 'Current signup acknowledgements required';
  end if;
  insert into buy_admin.signup_receipts(user_id, documents) values (new.id, docs);
  insert into public.risk_disclaimer_acceptances(user_id, version) values (new.id, docs->>'risk');
  return new;
end $$;
revoke all on function buy_admin.record_signup() from public, anon, authenticated;

commit;
select public.buy_signup_v2_ready() as signup_ready,
       position('"policies":"2026-12-21.1"' in
         pg_get_functiondef('buy_admin.record_signup()'::regprocedure)) > 0 as policy_updated;
