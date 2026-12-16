-- v0.8.0: invite-only registration and membership.
-- Run AFTER 003_risk_disclosure_and_sex.sql with Auth signups still disabled.
-- Existing users, profiles, journals and acknowledgements are NOT changed.
-- Invite addresses are private; add one row per tester in the SQL Editor.
begin;

create schema if not exists buy_admin;
revoke all on schema buy_admin from public, anon, authenticated;

create table if not exists buy_admin.beta_invitations (
  email text primary key check (email = lower(btrim(email)) and char_length(email) between 3 and 254
    and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  invited_at timestamptz not null default now(),
  claim_before timestamptz not null default (now() + interval '14 days'),
  claimed_by uuid unique references auth.users(id) on delete cascade,
  claimed_at timestamptz,
  revoked_at timestamptz,
  constraint beta_claim_pair check ((claimed_by is null) = (claimed_at is null))
);
alter table buy_admin.beta_invitations enable row level security;
revoke all on buy_admin.beta_invitations from public, anon, authenticated;

-- An AFTER INSERT trigger runs atomically within Auth's user creation.
-- If an invitation is missing, expired, claimed or revoked, user creation
-- rolls back (including the existing profile trigger's insert).
-- Existing users are unaffected. Once claimed, membership follows the UUID
-- rather than an editable email or any client-supplied metadata.
create or replace function buy_admin.claim_beta_invitation()
returns trigger language plpgsql security definer
set search_path = ''
as $$
begin
  update buy_admin.beta_invitations
  set claimed_by = new.id, claimed_at = now()
  where email = lower(btrim(new.email))
    and claimed_by is null and revoked_at is null and claim_before > now();
  if not found then
    raise exception 'An active private beta invitation is required';
  end if;
  return new;
end;
$$;
revoke all on function buy_admin.claim_beta_invitation() from public, anon, authenticated;
drop trigger if exists on_buy_beta_invitation_claim on auth.users;
create trigger on_buy_beta_invitation_claim
  after insert on auth.users for each row execute function buy_admin.claim_beta_invitation();

-- The public RPC reveals only one boolean about the authenticated caller.
-- It takes no email, UUID or other argument. The API checks it on every
-- non-owner hosted request, so revocation is not cached.
create or replace function public.buy_beta_has_access()
returns boolean language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from buy_admin.beta_invitations i
    join auth.users u on u.id = i.claimed_by
    where i.claimed_by = (select auth.uid())
      and i.revoked_at is null
      and u.email_confirmed_at is not null
  );
$$;
revoke all on function public.buy_beta_has_access() from public, anon, authenticated;
grant execute on function public.buy_beta_has_access() to authenticated;

-- A public readiness check contains no rows, e-mail addresses or user IDs.
-- The app does not show registration until the database trigger is enabled.
create or replace function public.buy_beta_signup_ready()
returns boolean language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from pg_catalog.pg_trigger t
      join pg_catalog.pg_class c on c.oid = t.tgrelid
      join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'auth' and c.relname = 'users'
      and t.tgname = 'on_buy_beta_invitation_claim'
      and t.tgenabled in ('O','A') and not t.tgisinternal
  );
$$;
revoke all on function public.buy_beta_signup_ready() from public, anon, authenticated;
grant execute on function public.buy_beta_signup_ready() to anon, authenticated;

commit;
