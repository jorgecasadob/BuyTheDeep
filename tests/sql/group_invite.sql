-- Disposable database only. The reader fixture has a valid profile and receipts.
do $$
declare
  link text := buy_admin.new_group_link();
  token text := split_part(link, '#join=', 2);
  metadata jsonb;
  guest uuid;
  reason text;
begin
  assert token ~ '^[0-9a-f]{64}$';
  assert not has_function_privilege('authenticated','buy_admin.new_group_link()','EXECUTE');
  assert not has_table_privilege('anon','buy_admin.group_invite','SELECT');
  select raw_user_meta_data || jsonb_build_object('username','groupmember','group_invite',token)
    into strict metadata from auth.users where email='reader@example.test';
  foreach reason in array array['invalid','expired','paused','full','revoked','receipts'] loop
    begin
      if reason='expired' then update buy_admin.group_invite set expires_at=now(); end if;
      if reason='paused' then update buy_admin.review_config set accepting=false; end if;
      if reason='full' then update buy_admin.group_invite set remaining=0; end if;
      if reason='revoked' then
        insert into buy_admin.beta_invitations(email,revoked_at) values('link@example.test',now());
      end if;
      insert into auth.users(email,raw_user_meta_data) values('link@example.test',
        case reason when 'invalid' then metadata || jsonb_build_object('group_invite',repeat('0',64))
                    when 'receipts' then metadata - 'acknowledgements' else metadata end);
      raise exception 'Unexpected acceptance %',reason;
    exception when raise_exception then
      if sqlerrm not in ('Group invitation unavailable','An active private beta invitation is required',
                         'Current signup acknowledgements required') then raise; end if;
    end;
    assert (select remaining=20 from buy_admin.group_invite);
  end loop;
  insert into auth.users(email,raw_user_meta_data) values('link@example.test',metadata) returning id into guest;
  perform set_config('test.uid',guest::text,false);
  assert not public.buy_beta_has_access();
  assert not exists(select from buy_admin.applications where applicant=guest);
  assert not (select raw_user_meta_data ? 'group_invite' from auth.users where id=guest);
  assert (select remaining=19 from buy_admin.group_invite);
  update auth.users set email_confirmed_at=now() where id=guest;
  assert public.buy_beta_has_access() and not public.buy_review_pending();
  assert buy_admin.new_group_link() <> link;
  assert (select remaining=19 from buy_admin.group_invite);
  assert public.buy_beta_has_access();
  update buy_admin.beta_invitations set revoked_at=now() where claimed_by=guest;
  assert not public.buy_beta_has_access();
  insert into auth.users(email,raw_user_meta_data)
    values('manual@example.test',(metadata - 'group_invite') || '{"username":"manualguest","application":"v1"}')
    returning id into guest;
  perform set_config('test.uid',guest::text,false);
  assert public.buy_review_pending() and not public.buy_beta_has_access();
end $$;
