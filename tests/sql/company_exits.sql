-- Disposable test database only, with the company schema and a stubbed auth.uid().
begin;
set local test.uid='00000000-0000-0000-0000-000000000001';
insert into auth.users values (auth.uid(),now()),('00000000-0000-0000-0000-000000000002',now());
insert into public.risk_disclaimer_acceptances select id,'2026-12-16.1' from auth.users;
insert into buy_admin.publisher(user_id) values(auth.uid());
insert into buy_admin.exit_plans(publisher,symbol,asset,swing_opened,open_before,average_usd,first_usd)
 values(auth.uid(),'TEST','Example','2024-01-01','2024-01-02',100,105);
do $$
declare
  k uuid := (public.caroni_board()#>>'{positions,0,id}')::uuid;
  r numeric;
begin
  perform public.caroni_share_exits(k,true);
  perform public.caroni_share_exits(k,false);
  assert public.caroni_board()#>>'{positions,0,published}' is null;
  assert jsonb_array_length(public.caroni_history()->'rows')=0;
  perform public.caroni_share_exits(k,true);
  perform public.caroni_record_exit(k,0,'2024-01-01',1,'2024-01-02',0.25,104,false,false);
  assert jsonb_array_length(public.caroni_history()->'rows')=0;
  assert jsonb_array_length(public.caroni_board()#>'{positions,0,fills}')=1;
  begin
    perform public.caroni_record_exit(k,0,'2024-01-01',1,'2024-01-02',0.25,104,false,false);
    assert false;
  exception when raise_exception then assert sqlerrm='stale_exit'; end;
  begin
    perform public.caroni_record_exit(k,1,'2024-01-01',1,'2024-01-02',0.76,104,true,true);
    assert false;
  exception when raise_exception then assert sqlerrm='invalid_exit'; end;
  perform set_config('test.uid','00000000-0000-0000-0000-000000000002',true);
  assert not ((public.caroni_board()#>'{positions,0}') ?| array['id','fills','initial']);
  begin
    perform public.caroni_record_exit(k,1,'2024-01-01',1,'2024-01-03',0.75,112,true,true);
    assert false;
  exception when insufficient_privilege then null; end;
  perform set_config('test.uid','00000000-0000-0000-0000-000000000001',true);
  r:=public.caroni_record_exit(k,1,'2024-01-01',1,'2024-01-03',0.75,112,true,true);
  assert r=10;
  assert jsonb_array_length(public.caroni_board()->'positions')=0;
  begin
    perform public.caroni_record_exit(k,1,'2024-01-01',1,'2024-01-03',0.75,112,true,true);
    assert false;
  exception when raise_exception then assert sqlerrm='stale_exit'; end;
  insert into buy_admin.exit_plans(publisher,symbol,asset,open_before,average_usd,first_usd)
    values(auth.uid(),'TEST','Example','2024-01-04',100,105) returning id into k;
  r:=public.caroni_record_exit(k,0,'2024-01-03',1,'2024-01-03',1,95,true,false);
  assert r=-5;
  assert jsonb_array_length(public.caroni_history()->'rows')=2;
  perform set_config('test.uid','00000000-0000-0000-0000-000000000002',true);
  assert jsonb_array_length(public.caroni_history()->'rows')=1;
  assert (public.caroni_history()#>>'{rows,0,pct}')::numeric=10;
end $$;
rollback;
