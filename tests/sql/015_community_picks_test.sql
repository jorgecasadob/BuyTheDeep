-- Isolated Postgres regression test. Never run this fixture against any existing database.
\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create schema auth;
create schema buy_admin;
create table auth.users (id uuid primary key, email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable set search_path = '' as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
create table public.risk_disclaimer_acceptances (
  user_id uuid not null references auth.users(id), version text not null,
  accepted_at timestamptz not null default now(), primary key(user_id,version)
);
create table buy_admin.review_config (singleton boolean primary key, reviewer uuid not null, accepting boolean not null);
create table buy_admin.test_members (member uuid primary key);
create function public.buy_beta_has_access() returns boolean language sql stable security definer set search_path = '' as $$
 select exists(select from buy_admin.test_members where member=auth.uid())
$$;
-- All identities are fictional and exist only within this ephemeral test database.
insert into auth.users select ('00000000-0000-4000-8000-00000000000'||i)::uuid,
  case when i=7 then null else now() end from generate_series(1,7) i;
insert into public.risk_disclaimer_acceptances(user_id,version)
  select id,'2026-12-16.1' from auth.users where id <> '00000000-0000-4000-8000-000000000006';
insert into buy_admin.test_members values
 ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002'),
 ('00000000-0000-4000-8000-000000000003'),('00000000-0000-4000-8000-000000000006'),
 ('00000000-0000-4000-8000-000000000007');
insert into buy_admin.review_config values(true,'00000000-0000-4000-8000-000000000004',true);

-- Exact checked-in migrations in dependency order, not rewritten approximations.
\ir 014_research_ideas.sql
\ir 015_community_picks.sql

-- 014: reviewers see aggregate queue; members see only their own submissions.
do $$ begin
  if has_table_privilege('anon','buy_admin.research_ideas','select')
    or has_table_privilege('authenticated','buy_admin.research_ideas','select')
    or has_table_privilege('authenticated','buy_admin.research_ideas','insert')
    or has_table_privilege('authenticated','buy_admin.research_ideas','update')
    or has_function_privilege('anon','public.research_ideas(text,text,text)','execute')
    or not has_function_privilege('authenticated','public.research_ideas(text,text,text)','execute')
    or not (select relrowsecurity from pg_class where oid='buy_admin.research_ideas'::regclass)
    then raise exception '014 ACL/RLS failure'; end if;
end $$;

set role anon;
do $$ begin
  begin perform public.research_ideas(); raise exception '014 anonymous execute permitted';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','',false);
do $$ begin
  begin perform public.research_ideas(); raise exception '014 missing identity permitted';
  exception when insufficient_privilege then null; end;
end $$;
do $$ declare id uuid; begin
  foreach id in array array['00000000-0000-4000-8000-000000000005'::uuid,
    '00000000-0000-4000-8000-000000000006'::uuid,'00000000-0000-4000-8000-000000000007'::uuid] loop
    perform set_config('request.jwt.claim.sub',id::text,false);
    begin perform public.research_ideas(); raise exception '014 ineligible member list permitted';
    exception when insufficient_privilege then null; end;
    begin perform public.research_ideas('submit','AMD','short'); raise exception '014 ineligible member submit permitted';
    exception when insufficient_privilege then null; end;
  end loop;
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
do $$ declare result jsonb; begin
  result := public.research_ideas('submit','AMD','short');
  if result is distinct from '{"manager":false,"ideas":[{"symbol":"AMD","horizon":"short","count":1,"reviewed":false}]}'::jsonb
    then raise exception '014 member submit/own view'; end if;
  result := public.research_ideas('submit','AMD','short');
  if (result->'ideas'->0->>'count')::int <> 1 then raise exception '014 duplicate vote'; end if;
  begin perform public.research_ideas('review','AMD','short'); raise exception '014 member review permitted';
  exception when insufficient_privilege then null; end;
  begin perform public.research_ideas('submit','FAKE','short'); raise exception '014 invalid ticker permitted';
  exception when invalid_parameter_value then null; end;
  begin perform count(*) from buy_admin.research_ideas; raise exception '014 raw ideas readable';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
do $$ declare result jsonb; begin
  result := public.research_ideas();
  if result is distinct from '{"manager":false,"ideas":[]}'::jsonb then raise exception '014 member saw other member inputs'; end if;
  result := public.research_ideas('submit','AMD','short');
  if result is distinct from '{"manager":false,"ideas":[{"symbol":"AMD","horizon":"short","count":1,"reviewed":false}]}'::jsonb
    then raise exception '014 second member submit/own view'; end if;
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000004',false);
do $$ declare result jsonb; begin
  result := public.research_ideas();
  if result is distinct from '{"manager":true,"ideas":[{"symbol":"AMD","horizon":"short","count":2,"reviewed":false}]}'::jsonb
    then raise exception '014 reviewer aggregate or identity disclosure'; end if;
  result := public.research_ideas('review','AMD','short');
  if result is distinct from '{"manager":true,"ideas":[]}'::jsonb then raise exception '014 reviewer mark reviewed'; end if;
  begin perform count(*) from buy_admin.research_ideas; raise exception '014 reviewer raw ideas readable';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
do $$ declare result jsonb; begin
  result := public.research_ideas();
  if result is distinct from '{"manager":false,"ideas":[{"symbol":"AMD","horizon":"short","count":1,"reviewed":true}]}'::jsonb
    then raise exception '014 reviewed status missing'; end if;
end $$;

reset role;
select 'RESEARCH IDEAS SQL QA PASSED' as result;



do $$ begin
  if has_table_privilege('anon','buy_admin.community_pick_votes','select')
    or has_table_privilege('authenticated','buy_admin.community_pick_votes','select')
    or has_table_privilege('authenticated','buy_admin.community_pick_votes','insert')
    or has_table_privilege('authenticated','buy_admin.community_pick_votes','delete')
    or has_function_privilege('anon','public.community_picks(text,text,text)','execute')
    or not has_function_privilege('authenticated','public.community_picks(text,text,text)','execute')
    or not (select relrowsecurity from pg_class where oid='buy_admin.community_pick_votes'::regclass)
    then raise exception 'ACL/RLS failure'; end if;
end $$;

set role anon;
do $$ begin
  begin perform public.community_picks(); raise exception 'anonymous execute permitted';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','',false);
do $$ begin
  begin perform public.community_picks(); raise exception 'missing identity permitted';
  exception when insufficient_privilege then null; end;
end $$;
-- revoked, missing risk acceptance, unconfirmed identity
do $$ declare id uuid; begin
  foreach id in array array['00000000-0000-4000-8000-000000000005'::uuid,
    '00000000-0000-4000-8000-000000000006'::uuid,'00000000-0000-4000-8000-000000000007'::uuid] loop
    perform set_config('request.jwt.claim.sub',id::text,false);
    begin perform public.community_picks(); raise exception 'ineligible member permitted';
    exception when insufficient_privilege then null; end;
  end loop;
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
do $$ declare p text := to_char(date_trunc('month',now() at time zone 'UTC'),'YYYY-MM'); result jsonb; begin
  result := public.community_picks('like','AMD',p);
  if result->'myLikes' <> '["AMD"]'::jsonb or result->'leaders' <> '[]'::jsonb then raise exception 'first vote / threshold'; end if;
  perform public.community_picks('like','AMD',p);
  perform public.community_picks('like','INTC',p);
  result := public.community_picks('like','QCOM',p);
  if jsonb_array_length(result->'myLikes') <> 3 then raise exception 'limit / duplicate'; end if;
  begin perform public.community_picks('like','ADBE',p); raise exception 'fourth pick permitted';
  exception when check_violation then null; end;
  begin perform public.community_picks('like','FAKE',p); raise exception 'unsupported ticker permitted';
  exception when invalid_parameter_value then null; end;
  begin perform public.community_picks('unlike','AMD','2000-01'); raise exception 'stale month permitted';
  exception when invalid_parameter_value then null; end;
  begin perform count(*) from buy_admin.community_pick_votes; raise exception 'raw votes readable';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
do $$ declare p text := to_char(date_trunc('month',now() at time zone 'UTC'),'YYYY-MM'); result jsonb; begin
  result := public.community_picks('like','AMD',p);
  if result->'myLikes' <> '["AMD"]'::jsonb or result->'leaders' <> '[]'::jsonb then raise exception 'second vote / privacy threshold'; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',false);
do $$ declare p text := to_char(date_trunc('month',now() at time zone 'UTC'),'YYYY-MM'); result jsonb; begin
  result := public.community_picks('like','AMD',p);
  if result->'myLikes' <> '["AMD"]'::jsonb or result->'leaders' <> '[{"symbol":"AMD","count":3}]'::jsonb then raise exception 'third vote / aggregate'; end if;
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000004',false);
do $$ declare result jsonb; begin
  result := public.community_picks();
  if result->'myLikes' <> '[]'::jsonb or result->'leaders' <> '[{"symbol":"AMD","count":3}]'::jsonb then raise exception 'reviewer aggregate / own votes'; end if;
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
do $$ declare p text := to_char(date_trunc('month',now() at time zone 'UTC'),'YYYY-MM'); result jsonb; begin
  result := public.community_picks('unlike','AMD',p);
  if jsonb_array_length(result->'myLikes') <> 2 or result->'leaders' <> '[]'::jsonb then raise exception 'unlike or small-count suppression'; end if;
end $$;

reset role;
select 'COMMUNITY PICKS SQL QA PASSED' as result;
