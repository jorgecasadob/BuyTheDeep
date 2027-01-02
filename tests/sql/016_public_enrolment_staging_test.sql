-- ONLY dedicated empty BuyTheDeep Staging DB. All fictional fixtures roll back.
begin;
do $$ begin
  if exists(select from auth.users) or exists(select from buy_admin.public_memberships)
    or exists(select from buy_admin.beta_invitations) or exists(select from buy_admin.review_config)
    or exists(select from buy_admin.applications) or exists(select from buy_admin.research_ideas)
    or exists(select from buy_admin.community_pick_votes)
    or (select signup_open or access_open from buy_admin.public_enrolment) then
    raise exception 'Expected empty staging fixtures and disabled gates';
  end if;
  if public.buy_public_signup_documents() is not null then
    raise exception 'Public signups open by default';
  end if;
end $$;

-- Helper uses the real Auth INSERT/profile/invitation/receipt triggers but sends no mail.
create function pg_temp.qa_signup(n int, address text, is_public boolean, docs jsonb,
  confirmed boolean default false, age int default 30, marker text default 'v1',
  application boolean default false) returns uuid language plpgsql as $$
declare
  who uuid := ('10000000-0000-4000-8000-' || lpad(n::text,12,'0'))::uuid;
  metadata jsonb := jsonb_build_object('first_name','Fictional','last_name','QA','age',age,
    'username','qa_public_'||n,'country_code','ES','acknowledgements',docs);
begin
  if is_public then metadata := metadata || jsonb_build_object('public_signup',marker); end if;
  if application then metadata := metadata || '{"application":"v1"}'::jsonb; end if;
  insert into auth.users(id,aud,role,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
  values(who,'authenticated','authenticated',address,case when confirmed then now() else null end,
    '{"provider":"email","providers":["email"]}'::jsonb,metadata);
  return who;
end $$;

-- The versions below are fictional test labels only; never use them as actual legal approval.
do $$ declare new_docs jsonb := '{"policies":"2027-01-02.99","agreement":"2027-01-02.99","risk":"2026-12-16.1"}';
  old_docs jsonb := '{"policies":"2026-12-21.1","agreement":"2026-12-18.1","risk":"2026-12-16.1"}';
begin
  begin
    perform pg_temp.qa_signup(1,'qa-public-closed@example.invalid',true,new_docs);
    raise exception 'Closed enrolment accepted signup';
  exception when insufficient_privilege then null; end;

  begin
    update buy_admin.public_enrolment set signup_open=true,access_open=true,
      policies_version='2026-12-21.1',agreement_version='2026-12-18.1';
    raise exception 'Beta document versions can open public enrolment';
  exception when check_violation then null; end;

  -- Existing invitations still work while the new gate is closed.
  insert into buy_admin.beta_invitations(email) values('qa-legacy@example.invalid');
  perform pg_temp.qa_signup(2,'qa-legacy@example.invalid',false,old_docs,true);
  insert into buy_admin.beta_invitations(email,revoked_at) values('qa-revoked-invite@example.invalid',now());
  insert into buy_admin.beta_invitations(email,claim_before) values('qa-expired-invite@example.invalid',now()-interval '1 day');
  insert into buy_admin.review_config(singleton, reviewer, accepting)
    values(true,'10000000-0000-4000-8000-000000000002',true);
  perform pg_temp.qa_signup(3,'qa-pending@example.invalid',false,old_docs,true,30,'v1',true);

  update buy_admin.public_enrolment set signup_open=true,access_open=true,
    policies_version='2027-01-02.99',agreement_version='2027-01-02.99';
  if public.buy_public_signup_documents() is distinct from new_docs then
    raise exception 'Open gate did not report exact document versions';
  end if;

  begin perform pg_temp.qa_signup(4,'qa-old-documents@example.invalid',true,old_docs);
    raise exception 'Old acknowledgements accepted';
  exception when insufficient_privilege then null; end;
  begin perform pg_temp.qa_signup(5,'qa-bad-marker@example.invalid',true,new_docs,false,30,'fake');
    raise exception 'Unknown enrolment marker accepted';
  exception when insufficient_privilege then null; end;
  begin perform pg_temp.qa_signup(6,'qa-revoked-invite@example.invalid',true,new_docs);
    raise exception 'Revoked invitation bypassed';
  exception when insufficient_privilege then null; end;
  begin perform pg_temp.qa_signup(7,'qa-expired-invite@example.invalid',true,new_docs);
    raise exception 'Expired invitation bypassed';
  exception when insufficient_privilege then null; end;
  begin perform pg_temp.qa_signup(8,'qa-mixed@example.invalid',true,new_docs,false,30,'v1',true);
    raise exception 'Public/application marker combination accepted';
  exception when insufficient_privilege then null; end;
  begin perform pg_temp.qa_signup(9,'qa-minor@example.invalid',true,new_docs,false,17);
    raise exception 'Underage signup accepted';
  exception when check_violation then null; end;

  perform pg_temp.qa_signup(10,'qa-new-public@example.invalid',true,new_docs);
  perform pg_temp.qa_signup(11,'qa-no-risk@example.invalid',true,new_docs,true);
  if (select count(*) from buy_admin.public_memberships) <> 2
     or not exists(select from buy_admin.signup_receipts where user_id='10000000-0000-4000-8000-000000000010' and documents=new_docs)
     or exists(select from buy_admin.beta_invitations where claimed_by='10000000-0000-4000-8000-000000000010')
     or exists(select from buy_admin.applications where applicant='10000000-0000-4000-8000-000000000010')
     or exists(select from buy_admin.premium where person='10000000-0000-4000-8000-000000000010')
  then raise exception 'Public enrollment or entitlement separation failed'; end if;
end $$;

-- Client table grants and role checks: only active versions are anonymously readable.
do $$ begin
  if has_table_privilege('anon','buy_admin.public_enrolment','select')
    or has_table_privilege('authenticated','buy_admin.public_enrolment','update')
    or has_table_privilege('authenticated','buy_admin.public_memberships','select')
    or has_table_privilege('authenticated','buy_admin.public_memberships','insert')
    or has_table_privilege('authenticated','buy_admin.public_memberships','update')
    or has_function_privilege('anon','public.buy_public_has_access()','execute')
    or not has_function_privilege('authenticated','public.buy_public_has_access()','execute')
    or not (select relrowsecurity from pg_class where oid='buy_admin.public_memberships'::regclass)
    or not (select relrowsecurity from pg_class where oid='buy_admin.public_enrolment'::regclass)
  then raise exception 'Public registration ACL/RLS failure'; end if;
end $$;

set role anon;
do $$ begin
  if public.buy_public_signup_documents() is null then raise exception 'Readiness unavailable'; end if;
  begin perform public.buy_public_has_access(); raise exception 'Anonymous member access allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- Test the actual access predicate with real roles and caller UUIDs, not token issuance.
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000010',true);
do $$ begin
  if public.buy_public_has_access() or public.buy_beta_has_access() or public.buy_journal_allowed() then
    raise exception 'Access before email confirmation';
  end if;
end $$;
reset role;
update auth.users set email_confirmed_at=now() where id='10000000-0000-4000-8000-000000000010';
-- Existing provider/billing invitation function must still be false for a public user.
do $$ begin
  if buy_admin.invited() then raise exception 'Public membership treated as complimentary invitation'; end if;
end $$;
set role authenticated;
do $$ declare r jsonb; label text:=to_char(date_trunc('month',now() at time zone 'UTC'),'YYYY-MM'); begin
  if not public.buy_public_has_access() or not public.buy_beta_has_access() or not public.buy_journal_allowed() then
    raise exception 'Confirmed public user did not gain access';
  end if;
  r := public.research_ideas('submit','AMD','short');
  if r->>'manager' <> 'false' then raise exception 'Public user got reviewer rights'; end if;
  r := public.community_picks('like','AMD',label);
  if r->'myLikes' <> '["AMD"]'::jsonb then raise exception 'Confirmed public member cannot vote'; end if;
  begin perform public.research_ideas('review','AMD','short'); raise exception 'Public user can review';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- Lock down the missing-risk case and prove old beta/pending statuses remain distinct.
delete from public.risk_disclaimer_acceptances where user_id='10000000-0000-4000-8000-000000000011';
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000011',true);
do $$ begin
  if public.buy_journal_allowed() then raise exception 'Missing risk acceptance permitted'; end if;
  begin perform public.community_picks(); raise exception 'Missing risk acceptance permitted in poll';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
do $$ begin
  if public.buy_public_has_access() or not public.buy_beta_has_access() then
    raise exception 'Legacy beta member access changed';
  end if;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
do $$ begin
  if public.buy_public_has_access() or public.buy_beta_has_access() or public.buy_journal_allowed() then
    raise exception 'Pending beta application now has public access';
  end if;
end $$;
reset role;
-- Editing mutable user metadata does not grant administrator or public-membership access.
update auth.users set raw_user_meta_data=raw_user_meta_data || '{"public_signup":"v1","role":"reviewer"}'::jsonb
  where id='10000000-0000-4000-8000-000000000003';
set role authenticated;
do $$ begin
  if public.buy_public_has_access() or public.buy_beta_has_access() then
    raise exception 'Claim spoof escalated access';
  end if;
end $$;
reset role;
-- Closing only enrolment preserves existing confirmed members; the emergency gate and
-- individual revoke stop new public accounts and direct feature RPC access.
update buy_admin.public_enrolment set signup_open=false;
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000010',true);
do $$ begin
  if public.buy_public_signup_documents() is not null or not public.buy_public_has_access() then
    raise exception 'Closing registration removed existing member access';
  end if;
end $$;
reset role;
update buy_admin.public_enrolment set access_open=false;
set role authenticated;
do $$ begin
  if public.buy_public_has_access() or public.buy_beta_has_access() or public.buy_journal_allowed() then
    raise exception 'Emergency access stop failed';
  end if;
end $$;
reset role;
update buy_admin.public_enrolment set access_open=true;
update buy_admin.public_memberships set revoked_at=now() where person='10000000-0000-4000-8000-000000000010';
set role authenticated;
do $$ begin
  if public.buy_public_has_access() or public.buy_beta_has_access() or public.buy_journal_allowed() then
    raise exception 'Revoked public member accessed app';
  end if;
  begin perform public.community_picks(); raise exception 'Revoked public member accessed poll';
  exception when insufficient_privilege then null; end;
  begin perform public.research_ideas(); raise exception 'Revoked public member accessed research';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
select 'STAGING PUBLIC ENROLMENT SQL QA PASSED (transaction rolled back)' as result,
       (select count(*) from auth.users) as remaining_users,
       (select count(*) from buy_admin.public_memberships) as remaining_public_memberships,
       (select signup_open from buy_admin.public_enrolment) as signup_open,
       (select access_open from buy_admin.public_enrolment) as access_open;
