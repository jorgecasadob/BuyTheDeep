-- Only for the disposable cluster created by the test runner.
create role anon;
create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
create table auth.users (
  id uuid primary key default gen_random_uuid(), email text unique,
  email_confirmed_at timestamptz, raw_app_meta_data jsonb default '{"provider":"email"}', raw_user_meta_data jsonb
);
\ir ../../supabase/schema.sql
\ir ../../supabase/001_country.sql
\ir ../../supabase/002_trading_log.sql
\ir ../../supabase/003_risk_disclosure_and_sex.sql
insert into auth.users(email, raw_user_meta_data) values ('old@example.test',
  '{"first_name":"Old","last_name":"User","age":32,"username":"legacy","country_code":"ES"}');
\ir ../../supabase/004_private_beta.sql
\ir ../../supabase/005_signup.sql

do $$
declare
  metadata jsonb := '{"first_name":"New","last_name":"User","age":22,"username":"newuser","country_code":"ES"}';
  docs jsonb := '{"policies":"2026-12-18.1","agreement":"2026-12-18.1","risk":"2026-12-16.1"}';
  candidate jsonb;
  guest uuid;
  client_role text;
begin
  assert public.buy_signup_v2_ready();
  assert exists (select from public.profiles where username='legacy');
  assert not exists (select from public.risk_disclaimer_acceptances);
  assert not exists (select from buy_admin.signup_receipts);
  insert into buy_admin.beta_invitations(email) values ('new@example.test');
  foreach candidate in array array[metadata, metadata || jsonb_build_object(
      'acknowledgements', docs || '{"risk":"outdated"}'::jsonb)] loop
    begin
      insert into auth.users(email,raw_user_meta_data) values ('new@example.test',candidate);
      raise exception 'Unexpected signup success';
    exception when raise_exception then
      if sqlerrm <> 'Current signup acknowledgements required' then raise; end if;
    end;
    assert not exists (select from buy_admin.beta_invitations where claimed_by is not null);
    assert not exists (select from public.profiles where username='newuser');
  end loop;
  metadata := metadata || jsonb_build_object('acknowledgements',docs);
  begin
    insert into auth.users(email,raw_user_meta_data) values ('stranger@example.test',metadata);
    raise exception 'Uninvited signup succeeded';
  exception when raise_exception then
    if sqlerrm <> 'An active private beta invitation is required' then raise; end if;
  end;
  insert into auth.users(email,raw_user_meta_data) values ('new@example.test',metadata) returning id into guest;
  assert exists (select from public.profiles where id=guest);
  assert exists (select from buy_admin.beta_invitations where claimed_by=guest);
  assert exists (select from public.risk_disclaimer_acceptances where user_id=guest and version=docs->>'risk');
  update auth.users set raw_user_meta_data='{}' where id=guest;
  assert exists (select from buy_admin.signup_receipts where user_id=guest and documents=docs);
  foreach client_role in array array['anon','authenticated'] loop
    assert not has_schema_privilege(client_role,'buy_admin','USAGE');
    assert not has_table_privilege(client_role,'buy_admin.signup_receipts','SELECT,INSERT,UPDATE,DELETE');
    assert has_function_privilege(client_role,'public.buy_signup_v2_ready()','EXECUTE');
  end loop;
  delete from auth.users where id=guest;
  assert not exists (select from buy_admin.signup_receipts);
end $$;
alter table auth.users disable trigger on_buy_signup_receipt;
do $$ begin assert not public.buy_signup_v2_ready(); end $$;
alter table auth.users enable trigger on_buy_signup_receipt;
alter table auth.users disable trigger on_buy_beta_invitation_claim;
do $$ begin assert not public.buy_signup_v2_ready(); end $$;
