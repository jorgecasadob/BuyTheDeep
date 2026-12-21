-- Disposable fixture only. Run after tests/sql/signup.sql and 006_positions.sql.
alter table auth.users enable trigger on_buy_beta_invitation_claim;
\ir ../../supabase/007_beta_privacy.sql
\ir ../../supabase/008_applications.sql
grant usage on schema auth to authenticated;
create or replace function auth.uid() returns uuid language sql as
$$ select current_setting('test.uid')::uuid $$;
insert into buy_admin.beta_invitations(email) values ('reader@example.test');
insert into auth.users(email,email_confirmed_at,raw_user_meta_data)
values ('reader@example.test',now(),'{"first_name":"Demo","last_name":"Reader","age":32,"username":"readertest","country_code":"ES","acknowledgements":{"policies":"2026-12-21.1","agreement":"2026-12-18.1","risk":"2026-12-16.1"}}');
update auth.users set email_confirmed_at=now() where email='old@example.test';
insert into buy_admin.publisher(user_id) select id from auth.users where email='old@example.test';
insert into public.risk_disclaimer_acceptances(user_id,version) select user_id,'2026-12-16.1' from buy_admin.publisher;
select set_config('test.uid',user_id::text,false) from buy_admin.publisher;
set role authenticated;
insert into public.trading_log(symbol,opened_on,practice,target_pct) values('ABC',current_date,false,10),('TEST',current_date,true,20);
do $$ declare pos uuid := (select id from public.trading_log where symbol='ABC');
begin
  assert jsonb_array_length(public.caroni_board()->'positions')=1;
  perform public.caroni_publish(pos,true);
  perform set_config('test.pos',pos::text,false);
  begin
    perform public.caroni_publish((select id from public.trading_log where practice),true);
    raise exception 'practice publish';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select set_config('test.uid',id::text,false) from auth.users where email='reader@example.test';
set role authenticated;
do $$ declare row_data jsonb:=public.caroni_board()->'positions'->0;
begin
  assert row_data->>'symbol'='ABC' and row_data - array['symbol','opened','published']='{}'::jsonb;
  assert not exists(select from public.trading_log);
  begin
    perform public.caroni_publish(current_setting('test.pos')::uuid,false);
    raise exception 'guest edited';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
update buy_admin.beta_invitations set revoked_at=now() where email='reader@example.test';
do $$ begin perform public.caroni_board(); raise exception 'revoked reader'; exception when insufficient_privilege then null; end $$;
select set_config('test.uid',user_id::text,false) from buy_admin.publisher;
set role authenticated;
update public.trading_log set closed_on=current_date,return_pct=2 where symbol='ABC';
do $$ begin assert public.caroni_board()->'positions'='[]'::jsonb; end $$;
reset role;
do $$ begin assert not exists(select from buy_admin.disclosures); end $$;

-- Pending applicants are authenticated but barred from all member resources.
insert into buy_admin.review_config(reviewer,accepting) select user_id,true from buy_admin.publisher;
insert into auth.users(email,raw_user_meta_data)
select 'pending@example.test',raw_user_meta_data||'{"username":"applicant","language":"es","application":"v1"}'::jsonb
from auth.users where email='reader@example.test';
do $$ begin assert public.buy_review('list')='[]'::jsonb; end $$;
update auth.users set email_confirmed_at=now() where email='pending@example.test';
select set_config('test.applicant',applicant::text,false) from buy_admin.applications;
select set_config('test.uid',current_setting('test.applicant'),false);
set role authenticated;
do $$ begin
  assert public.buy_review_pending() and not public.buy_beta_has_access();
  begin perform public.buy_review('approve',auth.uid()); raise exception 'self approval';
    exception when insufficient_privilege then null; end;
  begin insert into public.trading_log(symbol,opened_on,practice) values ('XYZ',current_date,true);
    raise exception 'pending log'; exception when insufficient_privilege then null; end;
  begin perform public.caroni_board(); raise exception 'pending board';
    exception when insufficient_privilege then null; end;
end $$;
reset role;
select set_config('test.uid',user_id::text,false) from buy_admin.publisher;
set role authenticated;
do $$ declare guest uuid:=current_setting('test.applicant')::uuid;
begin
  assert jsonb_array_length(public.buy_review('list'))=1;
  assert public.buy_review('approve',guest)->>'lang'='es';
  begin perform public.buy_review('approve',guest); raise exception 'duplicate approval';
    exception when raise_exception then if sqlerrm<>'Invalid transition' then raise; end if; end;
  perform public.buy_review('sent',guest);
  assert public.buy_review('list')='[]'::jsonb;
end $$;
select set_config('test.uid',current_setting('test.applicant'),false);
do $$ begin assert public.buy_beta_has_access() and not public.buy_review_pending(); end $$;
reset role;
