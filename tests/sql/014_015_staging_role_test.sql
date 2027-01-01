-- Report 6 evidence: ONLY run against the dedicated empty BuyTheDeep Staging database.
-- Never run in production. Review the project ID before execution. Uses real staging
-- auth.users/profile/invitation triggers, no production data, no email, and rolls back.
begin;
-- ONLY mglfeotpsurixmeabcfb, fresh staging; transaction rolls back every fictional row.
do $$ begin
  if exists(select from auth.users) or exists(select from buy_admin.beta_invitations)
    or exists(select from buy_admin.review_config) or exists(select from buy_admin.research_ideas)
    or exists(select from buy_admin.community_pick_votes) then
      raise exception 'Expected empty staging fixtures; stop';
  end if;
end $$;
insert into buy_admin.beta_invitations(email)
select 'qa-stage-'||i||'@example.invalid' from generate_series(1,7) i;
insert into auth.users(id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-4000-8000-00000000000'||i)::uuid,
  'authenticated','authenticated','qa-stage-'||i||'@example.invalid',
  case when i=7 then null else now() end,
  '{"provider":"email","providers":["email"]}'::jsonb,
  jsonb_build_object('first_name','Fictional','last_name','QA','age','30','username','qa_stage_'||i,'country_code','ES','acknowledgements','{"policies":"2026-12-21.1","agreement":"2026-12-18.1","risk":"2026-12-16.1"}'::jsonb)
from generate_series(1,7) i;
-- Real invitation trigger claims each invitation; then exercise actual revocation.
update buy_admin.beta_invitations set revoked_at=now() where email in ('qa-stage-4@example.invalid','qa-stage-5@example.invalid');
delete from public.risk_disclaimer_acceptances where user_id='00000000-0000-4000-8000-000000000006'::uuid;
insert into buy_admin.review_config(singleton, reviewer, accepting)
  values(true,'00000000-0000-4000-8000-000000000004',false);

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

rollback;
select 'STAGING 014 & 015 ROLE QA PASSED (transaction rolled back)' as result, (select count(*) from auth.users) as remaining_users, (select count(*) from buy_admin.research_ideas) as remaining_ideas, (select count(*) from buy_admin.community_pick_votes) as remaining_votes;
