begin;
select set_config('test.uid',id::text,true) from auth.users where email='link@example.test';
do $$ begin assert not has_table_privilege('authenticated','buy_admin.research_ideas','select'); end $$;
set local role authenticated;
do $$ begin
  assert not has_function_privilege('anon','public.research_ideas(text,text,text)','execute');
  assert public.research_ideas('submit','AMD','short')->'ideas'->0->>'symbol'='AMD';
  assert jsonb_array_length(public.research_ideas('submit','AMD','long')->'ideas')=1;
  begin perform public.research_ideas('submit','AAPL','long'); raise exception 'failed screen';
  exception when invalid_parameter_value then null; end;
  begin perform public.research_ideas('submit','NKE','bogus'); raise exception 'bad horizon';
  exception when invalid_parameter_value then null; end;
  begin perform public.research_ideas('review','AMD','short'); raise exception 'member reviewed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
update buy_admin.beta_invitations set revoked_at=null where email='reader@example.test';
select set_config('test.uid',id::text,true) from auth.users where email='reader@example.test';
do $$ begin
  assert public.research_ideas()->'ideas'='[]'::jsonb;
  perform public.research_ideas('submit','AMD','short');
end $$;
update buy_admin.beta_invitations set revoked_at=now() where email='reader@example.test';
do $$ begin perform public.research_ideas(); raise exception 'revoked access';
exception when insufficient_privilege then null; end $$;
select set_config('test.uid',reviewer::text,true) from buy_admin.review_config;
do $$ begin
  assert public.research_ideas()->'ideas'->0->>'count'='2';
  assert public.research_ideas('review','AMD','short')->'ideas'='[]'::jsonb;
end $$;
rollback;
