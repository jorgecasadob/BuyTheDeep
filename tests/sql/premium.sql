-- Disposable DB only. Reuse the valid group and public signup fixtures.
do $$
declare
  person_id uuid;
  first_end timestamptz;
begin
  update buy_admin.billing_config set digest=sha256(convert_to('test','UTF8'));
  select id into strict person_id from auth.users where email='link@example.test';
  perform set_config('test.uid',person_id::text,false);
  assert public.buy_billing('test','trial')->>'state'='blocked';
  update buy_admin.beta_invitations set revoked_at=null where claimed_by=person_id;
  update buy_admin.group_invite set expires_at=now();
  assert public.buy_billing('test')->>'state'='invited';
  assert public.buy_beta_has_access();
  select id into strict person_id from auth.users where email='manual@example.test';
  perform set_config('test.uid',person_id::text,false);
  assert public.buy_billing('test')->>'state'='blocked';
  update auth.users set email_confirmed_at=now() where id=person_id;
  assert not public.buy_beta_has_access() and not public.buy_journal_allowed();
  begin
    perform public.buy_billing('wrong','trial');
    raise exception 'untrusted grant';
  exception when insufficient_privilege then null; end;
  assert public.buy_billing('test')->>'state'='eligible';
  first_end:=(public.buy_billing('test','trial')->>'trialEnd')::timestamptz;
  assert first_end=now()+interval '24 hours';
  assert public.buy_beta_has_access() and public.buy_journal_allowed();
  update buy_admin.premium set trial_end=now()-interval '1 second' where person=person_id;
  assert public.buy_billing('test','trial')->>'state'='locked';
  assert not public.buy_beta_has_access();
  perform public.buy_billing('test','bind','cus_1');
  assert public.buy_billing('test','bind','cus_2')->>'customer'='cus_1';
  perform public.buy_billing('test','sync','cus_1',extract(epoch from now())::bigint+3600);
  assert public.buy_beta_has_access() and public.buy_journal_allowed();
  perform public.buy_billing('test','sync','cus_1',null);
  assert not public.buy_beta_has_access() and not public.buy_journal_allowed();
end $$;
