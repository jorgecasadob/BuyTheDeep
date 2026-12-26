-- Requires the installed company portfolio and history tables. Run once in Supabase SQL Editor.
begin;
alter table buy_admin.exit_plans
  add column if not exists finished date,
  add column if not exists initial_qty numeric(24,8) check(initial_qty > 0);
drop index if exists buy_admin.one_undated_plan;
create unique index one_undated_plan on buy_admin.exit_plans(publisher,symbol)
  where trade_id is null and finished is null;
create table if not exists buy_admin.caroni_fills (
  plan_id uuid references buy_admin.exit_plans(id),
  seq integer not null check(seq>0),
  sold date not null,
  qty numeric(24,8) not null check(qty>0),
  price numeric(18,8) not null check(price>0),
  primary key(plan_id,seq)
);
alter table buy_admin.caroni_fills enable row level security;
revoke all on buy_admin.caroni_fills from public,anon,authenticated;
alter table buy_admin.caroni_history
  add column if not exists source_plan uuid unique references buy_admin.exit_plans(id),
  add column if not exists shared_result boolean not null default false;

create or replace function public.caroni_board() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  owner_id uuid := (select user_id from buy_admin.publisher);
  manager boolean := coalesce(caller = owner_id,false);
begin
  if caller is null or not exists (select from auth.users where id=caller and email_confirmed_at is not null)
    or not exists (select from public.risk_disclaimer_acceptances where user_id=caller and version='2026-12-16.1')
    or not (manager or public.buy_beta_has_access()) then
    raise insufficient_privilege;
  end if;
  return jsonb_build_object('manager',manager,'positions',coalesce((
    select jsonb_agg(jsonb_build_object('symbol',t.symbol,'opened',t.opened_on,'published',d.published_at)
      || case when manager then jsonb_build_object('id',t.id,'private_target',t.target_pct) else '{}'::jsonb end
      || case when d.shared_target is not null then jsonb_build_object('target_pct',d.shared_target)
              else '{}'::jsonb end
      || case when p.id is not null and (manager or (d.trade_id is not null and p.shared_at is not null))
              then jsonb_build_object('plan',jsonb_build_object('name',p.asset,'average',p.average_usd,
                   'limits',array_remove(array[p.first_usd,p.second_usd],null),'shared',p.shared_at is not null))
              else '{}'::jsonb end
      order by t.opened_on desc,t.symbol,t.id)
    from public.trading_log t left join buy_admin.disclosures d on d.trade_id=t.id and d.publisher=owner_id
    left join buy_admin.exit_plans p on p.trade_id=t.id and p.publisher=owner_id and p.symbol=t.symbol
    where t.user_id=owner_id and t.practice=false and t.closed_on is null
      and (manager or d.trade_id is not null)
  ),'[]'::jsonb) || coalesce((
    -- Company positions are maintained independently of personal journal trades.
    select jsonb_agg(jsonb_build_object('symbol',p.symbol,'opened',p.swing_opened,
      'before',case when p.swing_opened is null then p.open_before end,'published',p.shared_at,
      'plan',jsonb_build_object('name',p.asset,'average',p.average_usd,
      'limits',array_remove(array[p.first_usd,p.second_usd],null),'shared',p.shared_at is not null))
      || case when manager then jsonb_build_object('id',p.id,
        'company',true,'initial',p.initial_qty::text,
        'fills',coalesce((select jsonb_agg(jsonb_build_object(
          'date',f.sold,'qty',f.qty::text,'price',f.price::text) order by f.seq)
          from buy_admin.caroni_fills f where f.plan_id=p.id),'[]'::jsonb)) else '{}'::jsonb end)
    from buy_admin.exit_plans p
    where p.publisher=owner_id and p.trade_id is null and p.finished is null and (manager or p.shared_at is not null)
  ),'[]'::jsonb));
end $$;

create or replace function public.caroni_share_exits(position_id uuid, visible boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  plan buy_admin.exit_plans;
begin
  if visible is null or not coalesce((public.caroni_board()->>'manager')::boolean,false)
    then raise insufficient_privilege; end if;
  select * into strict plan from buy_admin.exit_plans
    where publisher=auth.uid() and coalesce(trade_id,id)=position_id;
  if plan.trade_id is not null then
    perform public.caroni_publish(plan.trade_id,visible);
    if visible then
      update buy_admin.disclosures set shared_target=null where trade_id=plan.trade_id;
    end if;
  end if;
  update buy_admin.exit_plans set shared_at=case when visible then now() else null end
    where id=plan.id and publisher=auth.uid() and finished is null;
  if not found then raise insufficient_privilege; end if;
end $$;

create or replace function public.caroni_record_exit(
  position_id uuid, prior_count integer, entry_day date, total_qty numeric,
  sale_day date, sale_qty numeric, sale_price numeric, is_final boolean, share_result boolean
) returns numeric language plpgsql security definer set search_path='' as $$
declare
  p buy_admin.exit_plans;
  n integer;
  last_day date;
  sold_qty numeric;
  proceeds numeric;
  result numeric;
begin
  if not coalesce((public.caroni_board()->>'manager')::boolean,false)
    then raise insufficient_privilege; end if;
  select * into strict p from buy_admin.exit_plans
    where id=position_id and publisher=auth.uid() and trade_id is null for update;
  select count(*), max(sold), coalesce(sum(qty),0),coalesce(sum(qty*price),0)
    into n,last_day,sold_qty,proceeds from buy_admin.caroni_fills where plan_id=p.id;
  if p.finished is not null or n is distinct from prior_count
    then raise exception 'stale_exit'; end if;
  if entry_day is null or sale_day is null or not isfinite(entry_day) or not isfinite(sale_day)
    or entry_day >= p.open_before or (p.swing_opened is not null and p.swing_opened<>entry_day)
    or sale_day < greatest(entry_day,last_day) or sale_day > (now() at time zone 'Europe/Madrid')::date
    or total_qty is null or sale_qty is null or sale_price is null
    or total_qty<=0 or total_qty>=1e16 or sale_qty<=0 or sale_price<=0 or sale_price>=1e10
    or total_qty<>round(total_qty,8) or sale_qty<>round(sale_qty,8) or sale_price<>round(sale_price,8)
    or (p.initial_qty is not null and p.initial_qty<>total_qty)
    or is_final is null or share_result is null or (share_result and (not is_final or p.shared_at is null))
    or sale_qty+sold_qty>total_qty or is_final<>(sale_qty+sold_qty=total_qty)
    then raise exception 'invalid_exit'; end if;
  insert into buy_admin.caroni_fills(plan_id,seq,sold,qty,price)
    values(p.id,n+1,sale_day,sale_qty,sale_price);
  update buy_admin.exit_plans set initial_qty=total_qty,swing_opened=entry_day,
    finished=case when is_final then sale_day end,
    shared_at=case when not is_final then shared_at end
    where id=p.id;
  if is_final then
    result:=round(100*((proceeds+sale_price*sale_qty)/(p.average_usd*total_qty)-1),4);
    insert into buy_admin.caroni_history(publisher,symbol,opened,closed,cycle,pct,period_start,period_end,source_plan,shared_result)
      select p.publisher,p.symbol,entry_day,sale_day,coalesce(max(h.cycle),0)+1,result,
        sale_day,sale_day,p.id,share_result from buy_admin.caroni_history h
        where h.publisher=p.publisher and h.symbol=p.symbol and h.closed=sale_day;
  end if;
  return result;
end $$;

create or replace function public.caroni_history() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  manager boolean := coalesce((public.caroni_board()->>'manager')::boolean,false);
begin
  return (select jsonb_build_object(
    'from',min(h.period_start),'through',max(h.period_end),
    'rows',coalesce(jsonb_agg(jsonb_build_object('symbol',h.symbol,'opened',h.opened,
      'closed',h.closed,'pct',h.pct,'usd',h.source_plan is not null,
      'shared',h.shared_result) order by h.closed desc,h.symbol,h.cycle desc),'[]'::jsonb))
    from buy_admin.caroni_history h join buy_admin.publisher p on p.user_id=h.publisher
    where manager or (h.source_plan is not null and h.shared_result));
end $$;
revoke all on function public.caroni_record_exit(uuid,integer,date,numeric,date,numeric,numeric,boolean,boolean),
  public.caroni_history(),public.caroni_board(),public.caroni_share_exits(uuid,boolean) from public,anon,authenticated;
grant execute on function public.caroni_record_exit(uuid,integer,date,numeric,date,numeric,numeric,boolean,boolean),
  public.caroni_history(),public.caroni_board(),public.caroni_share_exits(uuid,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
