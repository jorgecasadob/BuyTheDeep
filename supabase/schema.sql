-- BUY THE DEEP personal research beta: run once in the project's SQL Editor.
-- Passwords and email are managed by Supabase Auth, not duplicated here.
-- This migration is intended for a NEW project with no pre-existing users.
begin;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  first_name text not null check (char_length(btrim(first_name)) between 1 and 60),
  last_name text not null check (char_length(btrim(last_name)) between 1 and 60),
  age smallint not null check (age between 18 and 120),
  username text not null unique check (username ~ '^[a-z0-9_]{3,24}$'),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
revoke all on public.profiles from public, anon, authenticated;
grant select on public.profiles to authenticated;

create policy "Read own profile"
  on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

-- Only this narrowly scoped trigger writes profiles. User-supplied metadata
-- is validated by database constraints and is NOT used for authorisation.
create function public.create_buy_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, first_name, last_name, age, username)
  values (
    new.id,
    btrim(new.raw_user_meta_data ->> 'first_name'),
    btrim(new.raw_user_meta_data ->> 'last_name'),
    (new.raw_user_meta_data ->> 'age')::smallint,
    lower(btrim(new.raw_user_meta_data ->> 'username'))
  );
  return new;
end;
$$;

revoke all on function public.create_buy_profile() from public, anon, authenticated;
create trigger on_buy_auth_user_created
  after insert on auth.users
  for each row execute function public.create_buy_profile();

commit;
