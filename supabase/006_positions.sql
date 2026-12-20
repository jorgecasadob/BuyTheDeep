-- Apply after 005. The SQL editor operator assigns the publisher separately.
begin;
alter table public.trading_log add column if not exists target_pct numeric(10,4)
  check (target_pct > 0 and target_pct <= 100000);
grant insert(target_pct), update(target_pct) on public.trading_log to authenticated;

-- One publisher, no browser grants. Changing publisher cannot inherit prior disclosures.
create table if not exists buy_admin.publisher (
  singleton boolean primary key default true check(singleton),
  user_id uuid unique not null references auth.users(id) on delete cascade
);
create table if not exists buy_admin.disclosures (
  trade_id uuid primary key references public.trading_log(id) on delete cascade,
  publisher uuid not null references buy_admin.publisher(user_id) on delete cascade,
  published_at timestamptz not null default now()
);
alter table buy_admin.publisher enable row level security;
alter table buy_admin.disclosures enable row level security;
revoke all on buy_admin.publisher, buy_admin.disclosures from public, anon, authenticated;

-- Closing or correcting a disclosed position withdraws it, even if later reopened.
create or replace function buy_admin.withdraw_position() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from buy_admin.disclosures where trade_id = new.id;
  return new;
end $$;
revoke all on function buy_admin.withdraw_position() from public, anon, authenticated;
drop trigger if exists withdraw_position on public.trading_log;
create trigger withdraw_position after update of opened_on, closed_on, symbol, practice on public.trading_log
for each row execute function buy_admin.withdraw_position();

-- Only the verified publisher receives the private candidate list. Readers see a
-- minimal projection. Targets, personal IDs and realised results never leave the journal.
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
      || case when manager then jsonb_build_object('id',t.id) else '{}'::jsonb end
      order by t.opened_on desc,t.symbol,t.id)
    from public.trading_log t left join buy_admin.disclosures d on d.trade_id=t.id and d.publisher=owner_id
    where t.user_id=owner_id and t.practice=false and t.closed_on is null
      and (manager or d.trade_id is not null)
  ),'[]'::jsonb));
end $$;

create or replace function public.caroni_publish(position_id uuid, visible boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if visible is null or not exists (select from buy_admin.publisher where user_id=auth.uid())
     or not exists (select from auth.users where id=auth.uid() and email_confirmed_at is not null)
     or not exists (select from public.risk_disclaimer_acceptances where user_id=auth.uid() and version='2026-12-16.1')
     then raise insufficient_privilege; end if;
  perform 1 from public.trading_log where id=position_id and user_id=auth.uid()
    and not practice and closed_on is null for update;
  if not found then raise insufficient_privilege; end if;
  if visible then
    insert into buy_admin.disclosures(trade_id,publisher) values(position_id,auth.uid())
      on conflict do nothing;
  else
    delete from buy_admin.disclosures where trade_id=position_id;
  end if;
end $$;
revoke all on function public.caroni_board(), public.caroni_publish(uuid,boolean) from public,anon,authenticated;
grant execute on function public.caroni_board(), public.caroni_publish(uuid,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
