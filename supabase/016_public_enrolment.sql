-- Default-off public enrolment foundation. Run AFTER 015, staging first.
-- No final legal versions are set, no production account or entitlement is modified.
begin;

create table buy_admin.public_enrolment (
  singleton boolean primary key default true check (singleton),
  signup_open boolean not null default false,
  access_open boolean not null default false,
  policies_version text,
  agreement_version text,
  check (not signup_open or (
    access_open
    and policies_version is not null and agreement_version is not null
    and policies_version ~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}\.[1-9][0-9]*$'
    and agreement_version ~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}\.[1-9][0-9]*$'
    and policies_version <> '2026-12-21.1'
    and agreement_version <> '2026-12-18.1'
  ))
);
insert into buy_admin.public_enrolment(singleton) values(true);
alter table buy_admin.public_enrolment enable row level security;
revoke all on buy_admin.public_enrolment from public, anon, authenticated;

-- Public membership is distinct from complimentary invited/billing entitlement.
-- The account UUID, not mutable email/user metadata, owns the membership.
create table buy_admin.public_memberships (
  person uuid primary key references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  revoked_at timestamptz
);
alter table buy_admin.public_memberships enable row level security;
revoke all on buy_admin.public_memberships from public, anon, authenticated;

-- Expose only the active versions; never data or operator configuration.
-- Opening registration requires a deliberate SQL-editor release action after legal approval.
create function public.buy_public_signup_documents() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'policies', policies_version, 'agreement', agreement_version, 'risk', '2026-12-16.1')
  from buy_admin.public_enrolment
  where signup_open and access_open and public.buy_signup_v2_ready();
$$;
revoke all on function public.buy_public_signup_documents() from public, anon, authenticated;
grant execute on function public.buy_public_signup_documents() to anon, authenticated;

-- The existing beta invitation and application branches remain unchanged.
-- Auth's INSERT triggers run in one transaction with profile and receipt creation.
create or replace function buy_admin.claim_beta_invitation()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  address_key text := lower(btrim(new.email));
  expected_docs jsonb;
begin
  if new.raw_user_meta_data ? 'public_signup' then
    -- Lock the release row so its flag/versions cannot change during enrolment.
    perform singleton from buy_admin.public_enrolment where singleton for share;
    expected_docs := public.buy_public_signup_documents();
    if expected_docs is null
       or new.raw_user_meta_data->>'public_signup' is distinct from 'v1'
       or new.raw_user_meta_data->'acknowledgements' is distinct from expected_docs
       or new.raw_user_meta_data ? 'application'
       or new.raw_app_meta_data->>'provider' is distinct from 'email'
       or address_key is null
       or address_key !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
       or char_length(address_key)>254
       or exists(select from buy_admin.beta_invitations where email=address_key)
       or exists(select from buy_admin.applications where address=address_key) then
      raise insufficient_privilege using message = 'Public registration unavailable';
    end if;
    insert into buy_admin.public_memberships(person) values(new.id);
    return new;
  end if;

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
revoke all on function buy_admin.claim_beta_invitation() from public, anon, authenticated;

-- Preserve historical beta receipts. Public receipts must match an explicitly released
-- document set; old beta versions cannot be used to open public registration.
create or replace function buy_admin.record_signup()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  docs jsonb := new.raw_user_meta_data -> 'acknowledgements';
  expected_docs jsonb := '{"policies":"2026-12-21.1","agreement":"2026-12-18.1","risk":"2026-12-16.1"}'::jsonb;
begin
  if new.raw_user_meta_data ? 'public_signup' then
    expected_docs := public.buy_public_signup_documents();
  end if;
  if expected_docs is null or docs is distinct from expected_docs then
    raise exception 'Current signup acknowledgements required';
  end if;
  insert into buy_admin.signup_receipts(user_id, documents) values (new.id, docs);
  insert into public.risk_disclaimer_acceptances(user_id, version) values (new.id, docs->>'risk');
  return new;
end $$;
revoke all on function buy_admin.record_signup() from public, anon, authenticated;

-- A public account is usable after real email verification, never from the client marker.
-- Closing signup does not revoke existing public accounts. access_open is a separate
-- emergency switch, and individual revocation is checked on every call.
create function buy_admin.public_member() returns boolean language sql stable security definer
set search_path = '' as $$
  select exists (
    select from buy_admin.public_memberships m
    join auth.users u on u.id=m.person
    join public.profiles p on p.id=m.person
    join buy_admin.signup_receipts r on r.user_id=m.person
    join buy_admin.public_enrolment c on c.singleton
    where m.person=(select auth.uid()) and m.revoked_at is null and c.access_open
      and u.email_confirmed_at is not null and p.age between 18 and 120
  );
$$;
revoke all on function buy_admin.public_member() from public, anon, authenticated;

-- Caller-bound boolean for frontend/server branching; no role or email arguments.
create function public.buy_public_has_access() returns boolean language sql stable security definer
set search_path = '' as $$
  select buy_admin.public_member();
$$;
revoke all on function public.buy_public_has_access() from public, anon, authenticated;
grant execute on function public.buy_public_has_access() to authenticated;

-- Keep pre-Stripe general application access distinct from Premium qualification.
-- Existing 013 subscription states and buy_admin.invited() are deliberately unchanged.
-- Do not activate public access alongside legacy live billing; future feature entitlements
-- and all portfolio RPC dependencies must be reviewed before production release.
create or replace function public.buy_beta_has_access() returns boolean language sql stable
security definer set search_path='' as $$
  select buy_admin.invited() or buy_admin.public_member() or exists(
    select from buy_admin.premium p join auth.users u on u.id=p.person
    join buy_admin.applications a on a.applicant=p.person
    where p.person=auth.uid() and u.email_confirmed_at is not null and a.approved is null
      and greatest(p.trial_end,p.verified_until)>now()
      and not exists(select from buy_admin.beta_invitations where claimed_by=p.person)
  );
$$;
revoke all on function public.buy_beta_has_access() from public, anon, authenticated;
grant execute on function public.buy_beta_has_access() to authenticated;

-- Existing accounts retain their legacy journal access behavior. Public accounts must
-- be confirmed, not revoked, and have the current risk acknowledgement even at the DB layer.
create or replace function public.buy_journal_allowed() returns boolean language sql stable
security definer set search_path='' as $$
  select case when auth.uid() is null then false
    when exists(select from buy_admin.public_memberships where person=auth.uid()) then
      buy_admin.public_member() and exists(select from public.risk_disclaimer_acceptances
        where user_id=auth.uid() and version='2026-12-16.1')
    else not exists(select from buy_admin.applications where applicant=auth.uid())
         or public.buy_beta_has_access()
    end;
$$;
revoke all on function public.buy_journal_allowed() from public, anon, authenticated;
grant execute on function public.buy_journal_allowed() to authenticated;
commit;
