-- Install after 008. Creating the private link is a separate owner action.
begin;
create table buy_admin.group_invite (
  singleton boolean primary key default true check (singleton),
  digest bytea not null,
  expires_at timestamptz not null,
  remaining integer not null check (remaining between 0 and 20)
);
alter table buy_admin.group_invite enable row level security;
revoke all on buy_admin.group_invite from public, anon, authenticated;

-- SQL editor only. Rotating a link keeps the remaining count for this cohort.
create function buy_admin.new_group_link() returns text
language plpgsql set search_path = '' as $$
declare
  token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not public.buy_review_open() then
    raise exception 'Beta registration is paused or incomplete';
  end if;
  insert into buy_admin.group_invite(digest, expires_at, remaining)
  values (sha256(convert_to(token, 'UTF8')), now() + interval '7 days', 20)
  on conflict (singleton) do update
    set digest = excluded.digest, expires_at = excluded.expires_at
    where buy_admin.group_invite.remaining > 0;
  if not found then raise exception 'Group full'; end if;
  return 'https://buy-the-deep.onrender.com/#join=' || token;
end $$;
revoke all on function buy_admin.new_group_link() from public, anon, authenticated;

-- Reserve a place before the existing AFTER INSERT invitation and receipt checks.
-- Failed signups roll back both the reservation and the invitation.
create function buy_admin.reserve_group_invite() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  token text := new.raw_user_meta_data->>'group_invite';
  address_key text := lower(btrim(new.email));
begin
  new.raw_user_meta_data := new.raw_user_meta_data - 'group_invite';
  if token is null or token !~ '^[a-f0-9]{64}$'
     or new.raw_app_meta_data->>'provider' is distinct from 'email'
     or address_key is null or not public.buy_review_open() then
    raise exception 'Group invitation unavailable';
  end if;

  -- Existing invitations follow the original claim rules, including revocations.
  if exists(select from buy_admin.beta_invitations where email=address_key) then
    return new;
  end if;
  -- Concurrent signups contend for the same row. Only one can take the last place.
  update buy_admin.group_invite set remaining = remaining - 1
    where digest = sha256(convert_to(token, 'UTF8'))
      and expires_at > clock_timestamp() and remaining > 0;
  if not found then raise exception 'Group invitation unavailable'; end if;
  insert into buy_admin.beta_invitations(email) values(address_key);
  return new;
end $$;
revoke all on function buy_admin.reserve_group_invite() from public, anon, authenticated;
create trigger on_buy_group_signup before insert on auth.users
  for each row when (new.raw_user_meta_data ? 'group_invite')
  execute function buy_admin.reserve_group_invite();
commit;
