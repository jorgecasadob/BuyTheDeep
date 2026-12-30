-- Optional beta module. Apply after 013. No access to journal or published positions.
begin;
create table buy_admin.research_ideas (
  member uuid references auth.users(id) on delete cascade,
  ticker text not null,
  horizon text not null check (horizon in ('short','long','hold')),
  submitted timestamptz not null default now(),
  reviewed timestamptz,
  primary key(member,ticker)
);
alter table buy_admin.research_ideas enable row level security;
revoke all on buy_admin.research_ideas from public, anon, authenticated;

-- Only the pinned reviewer can see the queue. No identity fields leave this function.
create function public.research_ideas(action text default 'list', symbol text default null,
  timeframe text default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who uuid := auth.uid();
  manager boolean := exists(select from buy_admin.review_config where reviewer=who);
begin
  if who is null or not exists(select from auth.users where id=who and email_confirmed_at is not null)
    or not exists(select from public.risk_disclaimer_acceptances where user_id=who and version='2026-12-16.1')
    or not (manager or public.buy_beta_has_access()) then raise insufficient_privilege; end if;
  if action='submit' then
    -- Exact first-stage matches in the 2024-12-20 archive. Python regression test checks parity.
    -- Missing fundamentals permit private research only. There is no publication endpoint.
    if symbol is null or symbol not in
      ('AMD','INTC','QCOM','ADBE','MU','TXN','AMAT','LRCX','KLAC','SNPS','UBER','ABNB','NKE','TGT',
       'PEP','MDLZ','CL','LLY','UNH','ABBV','MRK','PFE','TMO','AMGN','LMT','BA','UPS','XOM')
      or timeframe is null or timeframe not in ('short','long','hold') then
      raise invalid_parameter_value;
    end if;
    insert into buy_admin.research_ideas(member,ticker,horizon) values(who,symbol,timeframe)
      on conflict(member,ticker) do nothing;
  elsif action='review' and manager then
    update buy_admin.research_ideas set reviewed=now()
      where ticker=symbol and horizon=timeframe and reviewed is null;
  elsif action is distinct from 'list' then
    raise insufficient_privilege;
  end if;
  return jsonb_build_object('manager',manager,'ideas',coalesce((
    select jsonb_agg(jsonb_build_object('symbol',ticker,'horizon',horizon,'count',votes,'reviewed',done)
      order by votes desc,ticker,horizon) from (
      select ticker,horizon,reviewed is not null as done,count(*) as votes
      from buy_admin.research_ideas
      where (manager and reviewed is null) or (not manager and member=who)
      group by ticker,horizon,reviewed is not null
    ) grouped
  ),'[]'::jsonb));
end $$;
revoke all on function public.research_ideas(text,text,text) from public,anon;
grant execute on function public.research_ideas(text,text,text) to authenticated;
commit;
