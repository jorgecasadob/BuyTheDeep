-- Run ONLY against dedicated staging with signup disabled. No email sent. Entire transaction rolls back.
BEGIN;
DO $$ BEGIN
 IF EXISTS (SELECT FROM buy_admin.publisher) OR EXISTS(SELECT FROM buy_admin.exit_plans) OR
    NOT EXISTS (SELECT FROM pg_trigger WHERE tgname='buy_staging_only_signup_guard') OR
    (SELECT signup_open OR access_open FROM buy_admin.public_enrolment) THEN
   RAISE EXCEPTION 'Staging-only prerequisite failed';
 END IF;
END $$;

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
  update buy_admin.staging_signup_window set allowed_email_hash=encode(sha256(convert_to(lower(trim(address)), 'UTF8')), 'hex'), expires_at=clock_timestamp()+interval '2 minutes';
  insert into auth.users(id,aud,role,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
  values(who,'authenticated','authenticated',address,case when confirmed then now() else null end,
    '{"provider":"email","providers":["email"]}'::jsonb,metadata);
  return who;
end $$;


DO $$ DECLARE
  old_docs jsonb := '{"policies":"2026-12-21.1","agreement":"2026-12-18.1","risk":"2026-12-16.1"}';
  new_docs jsonb := '{"policies":"2027-01-02.99","agreement":"2027-01-02.99","risk":"2026-12-16.1"}';
BEGIN
 UPDATE buy_admin.public_enrolment SET signup_open=true,access_open=true,policies_version='2027-01-02.99',agreement_version='2027-01-02.99';
 PERFORM pg_temp.qa_signup(100,'qa-owner@example.invalid',true,new_docs,true);
 PERFORM pg_temp.qa_signup(101,'qa-member@example.invalid',true,new_docs,true);
 -- Simulate a previously invited member; real legacy signup was tested in milestone 14.
 DELETE FROM buy_admin.public_memberships WHERE person IN ('10000000-0000-4000-8000-000000000100','10000000-0000-4000-8000-000000000101');
 INSERT INTO buy_admin.beta_invitations(email,claimed_by,claimed_at) VALUES ('qa-owner@example.invalid','10000000-0000-4000-8000-000000000100',now()),('qa-member@example.invalid','10000000-0000-4000-8000-000000000101',now());
 PERFORM pg_temp.qa_signup(102,'qa-public-member@example.invalid',true,new_docs,true);
 PERFORM pg_temp.qa_signup(103,'qa-revoked-member@example.invalid',true,new_docs,true);
 PERFORM pg_temp.qa_signup(104,'qa-no-risk-member@example.invalid',true,new_docs,true);
 UPDATE buy_admin.public_memberships SET revoked_at=now() WHERE person='10000000-0000-4000-8000-000000000103';
 DELETE FROM public.risk_disclaimer_acceptances WHERE user_id='10000000-0000-4000-8000-000000000104';
 INSERT INTO buy_admin.publisher(user_id) VALUES('10000000-0000-4000-8000-000000000100');
 INSERT INTO buy_admin.exit_plans(id,publisher,open_before,symbol,asset,average_usd,first_usd,shared_at,swing_opened,initial_qty)
 VALUES ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000100','2026-12-20','QASHARE','Synthetic shared',100,110,now(),'2026-12-15',10),
 ('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000100','2026-12-20','QAPRIVATE','Synthetic private',100,110,null,'2026-12-15',20);
 INSERT INTO buy_admin.caroni_fills(plan_id,seq,sold,qty,price) VALUES('20000000-0000-4000-8000-000000000001',1,'2026-12-21',2,110);
 INSERT INTO buy_admin.invest_snapshots(publisher,as_of,kind,rate,source) VALUES('10000000-0000-4000-8000-000000000100','2026-12-20','all',5,'screen');
 IF EXISTS (SELECT FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='buy_admin' AND c.relname IN ('exit_plans','caroni_fills','caroni_history','invest_snapshots') AND (NOT c.relrowsecurity OR has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE'))) THEN RAISE EXCEPTION 'Private schema not isolated'; END IF;
END $$;
SET LOCAL ROLE anon;
DO $$ BEGIN
 BEGIN PERFORM public.caroni_board(); RAISE EXCEPTION 'Anonymous board permitted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.caroni_history(); RAISE EXCEPTION 'Anonymous history permitted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000100',true);
DO $$ DECLARE b jsonb; r numeric; BEGIN
 b:=public.caroni_board();
 IF b->>'manager'<>'true' OR jsonb_array_length(b->'positions')<>2 OR NOT EXISTS(SELECT FROM jsonb_array_elements(b->'positions') p WHERE p->>'symbol'='QASHARE' AND p->>'initial'='10.00000000' AND jsonb_array_length(p->'fills')=1) THEN RAISE EXCEPTION 'Manager board regression'; END IF;
 IF jsonb_array_length(public.caroni_growth())<>1 THEN RAISE EXCEPTION 'Manager growth regression'; END IF;
 PERFORM public.caroni_record_growth('2026-12-21',6,7);
 -- A final exit closes a shared synthetic plan; a private exit must not appear to members.
 r:=public.caroni_record_exit('20000000-0000-4000-8000-000000000001',1,'2026-12-15',10,'2026-12-22',8,110,true,true);
 IF r<>10 THEN RAISE EXCEPTION 'Exit calculation wrong'; END IF;
 r:=public.caroni_record_exit('20000000-0000-4000-8000-000000000002',0,'2026-12-15',20,'2026-12-22',20,105,true,false);
 IF r<>5 OR jsonb_array_length(public.caroni_history()->'rows')<>2 THEN RAISE EXCEPTION 'Private exit or history regression'; END IF;
END $$;
RESET ROLE;
INSERT INTO buy_admin.exit_plans(id,publisher,open_before,symbol,asset,average_usd,first_usd,shared_at,swing_opened,initial_qty)
VALUES ('20000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000100','2026-12-20','QAOPEN','Synthetic open',100,110,now(),'2026-12-15',25),
 ('20000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000100','2026-12-20','QAHIDDEN','Synthetic hidden',100,110,null,'2026-12-15',25);
SET LOCAL ROLE authenticated;
DO $$ DECLARE caller text; b jsonb; h jsonb; p jsonb; BEGIN
 FOREACH caller IN ARRAY ARRAY['10000000-0000-4000-8000-000000000101','10000000-0000-4000-8000-000000000102'] LOOP
  PERFORM set_config('request.jwt.claim.sub',caller,true);
  b:=public.caroni_board(); h:=public.caroni_history();
  IF b->>'manager'<>'false' OR jsonb_array_length(b->'positions')<>1 OR b->'positions'->0->>'symbol'<>'QAOPEN' OR jsonb_array_length(h->'rows')<>1 OR h->'rows'->0->>'symbol'<>'QASHARE' THEN RAISE EXCEPTION 'Member visibility regression'; END IF;
  p:=b->'positions'->0;
  IF p ?| ARRAY['id','initial','fills','private_target','company'] THEN RAISE EXCEPTION 'Private detail leaked'; END IF;
  BEGIN PERFORM public.caroni_growth(); RAISE EXCEPTION 'Member growth permitted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM public.caroni_record_growth('2026-12-22',7,8); RAISE EXCEPTION 'Member can alter growth'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM public.caroni_share_exits('20000000-0000-4000-8000-000000000004',true); RAISE EXCEPTION 'Member can publish'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM public.caroni_record_exit('20000000-0000-4000-8000-000000000003',0,'2026-12-15',25,'2026-12-22',25,110,true,true); RAISE EXCEPTION 'Member can record exit'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM public.caroni_publish_target('20000000-0000-4000-8000-000000000003',10); RAISE EXCEPTION 'Member can publish target'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 END LOOP;
 FOREACH caller IN ARRAY ARRAY['10000000-0000-4000-8000-000000000103','10000000-0000-4000-8000-000000000104'] LOOP
  PERFORM set_config('request.jwt.claim.sub',caller,true);
  BEGIN PERFORM public.caroni_board(); RAISE EXCEPTION 'Revoked/no-risk board permitted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM public.caroni_history(); RAISE EXCEPTION 'Revoked/no-risk history permitted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 END LOOP;
END $$;
RESET ROLE;

SELECT 'PASS: owner, legacy/public members, anonym, revoked/missing risk, private data, exit calculation, write restrictions' AS result;
ROLLBACK;