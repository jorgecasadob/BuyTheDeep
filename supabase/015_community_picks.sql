-- Opt-in community picks for the historical beta. Apply AFTER 014, on staging first.
-- This module never reads or writes portfolios, deposits, or trading records.
begin;

create table buy_admin.community_pick_votes (
  period date not null check (extract(day from period) = 1),
  member uuid not null references auth.users(id) on delete cascade,
  ticker text not null,
  primary key (period, member, ticker),
  check (ticker in
    ('AMD','INTC','QCOM','ADBE','MU','TXN','AMAT','LRCX','KLAC','SNPS','UBER','ABNB','NKE','TGT',
     'PEP','MDLZ','CL','LLY','UNH','ABBV','MRK','PFE','TMO','AMGN','LMT','BA','UPS','XOM'))
);
alter table buy_admin.community_pick_votes enable row level security;
revoke all on buy_admin.community_pick_votes from public, anon, authenticated;

-- The exposed RPC is the only client entry point. It deliberately accesses a private
-- table with a fixed result shape; identity, raw votes and private financial data
-- are never returned for another member. Authorization is checked on every call.
create function public.community_picks(
  action text default 'list',
  symbol text default null,
  expected_period text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  who uuid := auth.uid();
  month_start date := date_trunc('month', now() at time zone 'UTC')::date;
  month_label text := to_char(month_start, 'YYYY-MM');
  manager boolean := exists(select from buy_admin.review_config where reviewer = who);
begin
  if who is null
    or not exists(select from auth.users where id = who and email_confirmed_at is not null)
    or not exists(select from public.risk_disclaimer_acceptances
      where user_id = who and version = '2026-12-16.1')
    or not (manager or coalesce(public.buy_beta_has_access(), false)) then
    raise insufficient_privilege;
  end if;

  if action is null or action not in ('list', 'like', 'unlike') then
    raise invalid_parameter_value;
  end if;

  if action <> 'list' then
    -- The caller cannot vote in an arbitrary period, or on symbols outside
    -- the archive's eligible first-stage list (same universe as migration 014).
    if expected_period is distinct from month_label or symbol is null or symbol not in
      ('AMD','INTC','QCOM','ADBE','MU','TXN','AMAT','LRCX','KLAC','SNPS','UBER','ABNB','NKE','TGT',
       'PEP','MDLZ','CL','LLY','UNH','ABBV','MRK','PFE','TMO','AMGN','LMT','BA','UPS','XOM') then
      raise invalid_parameter_value;
    end if;

    -- Serialize mutations per member and period, including concurrent devices.
    perform pg_advisory_xact_lock(hashtext(who::text), hashtext(month_label));
    if action = 'like' then
      if not exists(select from buy_admin.community_pick_votes
          where period = month_start and member = who and ticker = symbol) then
        if (select count(*) from buy_admin.community_pick_votes
            where period = month_start and member = who) >= 3 then
          raise check_violation using message = 'Community pick limit reached';
        end if;
        insert into buy_admin.community_pick_votes(period, member, ticker)
          values (month_start, who, symbol);
      end if;
    else
      delete from buy_admin.community_pick_votes
        where period = month_start and member = who and ticker = symbol;
    end if;
  end if;

  return jsonb_build_object(
    'period', month_label,
    'myLikes', coalesce((
      select jsonb_agg(ticker order by ticker)
      from buy_admin.community_pick_votes
      where period = month_start and member = who
    ), '[]'::jsonb),
    'leaders', coalesce((
      select jsonb_agg(jsonb_build_object('symbol', ticker, 'count', votes)
        order by votes desc, ticker)
      from (
        select ticker, count(*) as votes
        from buy_admin.community_pick_votes
        where period = month_start
        group by ticker
        -- Small-count suppression reduces individual inference in this private beta.
        having count(*) >= 3
      ) aggregated
    ), '[]'::jsonb)
  );
end $$;
revoke all on function public.community_picks(text,text,text) from public, anon, authenticated;
grant execute on function public.community_picks(text,text,text) to authenticated;
commit;
