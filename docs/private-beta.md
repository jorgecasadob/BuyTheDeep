# v0.9.2 — private beta

## Updating from v0.9.1

1. Review the English and Spanish policies, user agreement and privacy notice before inviting testers. Review the company identity, controller, contact, retention and optional statistics with counsel. Archive the released wording and configured privacy values with each version. The receipt records the user's declaration, not proof that they read the text.
2. Keep the existing database. Pause new Auth signups during rollout. Apply only [005_signup.sql](../supabase/005_signup.sql) after migration 004. Check that signup_ready returns true. The trigger applies to all new Auth users including admin-created accounts. Older clients will fail to register. Existing accounts keep their existing risk gate.
3. Deploy the Flask build. Register stays visible in owner mode and links to a request for access. For actual enrollment, use the invited configuration in section 4 and an unused invitation. Re-enable email signup with confirmation required and reload the app. Try a new email, check that all three acknowledgements are required, confirm the email, then sign out and verify Register is still there.
4. The private buy_admin.signup_receipts table stores the UUID, document versions and database timestamp until account deletion. The signup transaction also records the risk version in the existing table. Change versions in both client and SQL whenever wording changes.
5. The Crypto tab uses selected symbols with deterministic fictional daily prices. It compares the final close with the trailing 50 and 200 closes and the highest of 365 simulated closes. These are not real lifetime highs or rankings.
6. In Scanner, Research and Crypto, verify dated releases and source links on Render. The protected /api/news route checks the Fed, BLS and SEC every 15 minutes on demand. The SEC requests identify BuyTheDeep using the public support address. The ribbon includes the next scheduled jobs or CPI release when available, source-language headlines and selected 8-K metadata. Calendar and search links remain if the feeds fail. No FMP access is needed. Verify pause, previous and next on a phone.

On a cold cache the news endpoint returns immediately and starts a background
refresh. The ribbon polls again after eight seconds. Only results available
within seven seconds enter that refresh. A total outage preserves the last
successful results and retries after two minutes. Releases older than 45 days
and scheduled events whose start time has passed are excluded. Official links
remain accessible. No user token is forwarded to the feeds.

## Fresh installation for v0.9.2

Owner preview is the default. Keep Supabase signups disabled while preparing the
database. Existing accounts can sign in. The app enables registration only when
the server explicitly enables it and supplies the reviewed controller, contact
email and mail provider. Owner preview and local personal research mode show a
request-access link instead. Changing the signup email clears all three checks.

## 1. Prepare the application

Use Node 24 and the project Python environment. Keep invite addresses, email
credentials and secret keys out of Git. Run these commands from the project root.

```sh
git check-ignore server/.env
npm ci
npm test
npm run lint
npm run build
```

## 2. Install the schema and signup triggers

Use a dedicated Supabase project. For a fresh project run each complete SQL file
in order. For an existing installation apply only outstanding migrations.
Follow the [owner provisioning instructions](authentication.md) after step 4
and before enabling invitation enforcement.
The triggers affect every new Auth user, including administrator-created accounts.

1. [Base schema](../supabase/schema.sql)
2. [001 country](../supabase/001_country.sql)
3. [002 trading log](../supabase/002_trading_log.sql)
4. [003 risk disclosure and sex](../supabase/003_risk_disclosure_and_sex.sql)
5. [004 private invitations](../supabase/004_private_beta.sql)
6. [005 signup receipts](../supabase/005_signup.sql)

Verify with this read-only query:

```sql
select
  to_regclass('buy_admin.beta_invitations') is not null as invitation_table_exists,
  (select relrowsecurity from pg_class
   where oid = to_regclass('buy_admin.beta_invitations')) as security_enabled,
  to_regclass('buy_admin.signup_receipts') is not null as receipt_table_exists,
  public.buy_signup_v2_ready() as signup_gate_ready;
```

All four should be true. Never grant the client roles access to the private
invitation table or expose buy_admin via the Data API. The public readiness and membership RPCs
return booleans only. The API checks the signed-in member's UUID and
confirmed email on every protected hosted request.

When you have chosen an actual tester, add their precise, normalised email
in SQL Editor. Replace the example below; do not insert the example itself.

```sql
insert into buy_admin.beta_invitations (email)
values (lower(btrim('tester@example.com')))
on conflict (email) do nothing;
```

Invitation addresses are administrator-only. Invitation claims expire after
14 days by default; once a verified account has claimed its invitation,
the member retains access until revoked. Never send or publish the entire
invitation list. The owner is recognised by the existing stable Auth UUID,
not by an invitation. Only verified members and the owner can access the
hosted research API. A user should confirm their own signup email only if
they personally initiated it.

To view pending and claimed invitations from SQL Editor:

```sql
select email, invited_at, claim_before, claimed_at, revoked_at
from buy_admin.beta_invitations
order by invited_at desc;
```

To revoke access, replace the example with the intended tester's email:

```sql
update buy_admin.beta_invitations
set revoked_at = now()
where email = lower(btrim('tester@example.com')) and revoked_at is null;
```

The next hosted API request will be denied for that member. Revocation does
not erase personal records or terminate sessions directly with Supabase,
where the existing own-account RLS policies still apply. Existing data in
a browser may remain visible until refreshing/signing out; no live data is
sent. For a mistaken claim or forgotten unconfirmed signup, inspect the
exact auth user and invitation first. Do not delete the owner or other users.
If appropriate, remove only the unconfirmed account with the user's agreement,
then issue a new invitation. Deleting the Auth account cascades to its
invitation and personal rows. Reset an expired unclaimed invite by changing
its claim_before to now() + interval '14 days'. Never reset a revoked
or already claimed invite accidentally.

## 3. Configure and test authentication email

Supabase's default email delivery is restricted to authorised project team
addresses. For external testers, configure a dedicated custom SMTP sender.
Owning an inbox does not automatically configure SMTP. Use a provider suited
to transactional email and follow its credential and sender-address rules.
A dedicated Gmail mailbox may be suitable for a tiny controlled test if Google
allows app passwords and the SMTP service works with Supabase; a verified
company domain and transactional provider are preferable for a wider launch.

- Supabase Auth > SMTP Settings: enable custom SMTP and use the actual
  provider's sender name (Buy the Deep), verified from-address, SMTP host,
  port, user and scoped SMTP credential. Do not paste credentials into chat,
  a VITE variable, Render or Git. Do not disable existing account security.
- Verify Site URL and redirect allowlist for the exact Render HTTPS origin.
- Keep email confirmation required. Keep new signups disabled until the
  migration above is confirmed and the owner-only build works. Do not grant
  testers Supabase organisation roles to get around mail restrictions.
- Send only requested verification/reset emails. Test external delivery,
  expiry, recovery and email changes; check spam and provider quota.
- Review customised email templates to ensure they link to the production app.

Official references:
- https://supabase.com/docs/guides/auth/auth-smtp
- https://supabase.com/docs/guides/auth/redirect-urls
- https://support.google.com/accounts/answer/185833

## 4. Review the privacy notice and configure the hosted beta

The owner is the personal data controller for this initial test. The app
contains a draft beta notice visible before registration and in the dashboard.
Before approving it, verify provider contracts, data locations/transfer
safeguards, applicable legal bases, actual contact details, retention, access,
correction, deletion and complaint/withdrawal procedures with appropriate
professional advice. Review the financial disclaimer separately; it is not
a regulatory licence. Do not sell or share personal data during the beta.
Collect no phone numbers or monetary position sizes. Sex remains optional.
Outcome analytics remain optional and aggregated as in v0.7.1.

The notice proposes reviewing and deleting or irreversibly anonymising beta
personal data within 90 days of the beta ending, with lawful retention and
continued-service exceptions. This is a manual operational commitment, not an
automated retention scheduler: only approve it if you can actually fulfil it,
including appropriate treatment of backups. Handle requests received at the
published privacy address. If an account must be deleted, confirm the
requester's identity and exact UUID, then use Supabase Authentication > Users
to delete that user, checking cascading profile, risk and journal records.
Handle retained provider logs/backups according to the reviewed policy.

In Render > Environment, retain the previous Supabase variables, NODE_ENV and
the verified owner. Add these values while the default remains owner-only:

| Key | Value |
| --- | --- |
| BETA_OWNER_ID | The existing owner's actual Supabase Auth UUID |
| BETA_PRIVACY_CONTROLLER | Owner's actual legal name |
| BETA_PRIVACY_EMAIL | Working contact email monitored by the owner |
| BETA_MAIL_PROVIDER | Name of the actual configured SMTP delivery provider |
| BETA_PRIVACY_REVIEWED | true ONLY after notice/practices reviewed |
| BETA_ACCESS_MODE | owner until migration, review and email setup confirmed |

The controller name, contact address and mail provider are intentionally
public in the notice; only use information intended for testers. No secrets or
invite addresses are included in the config endpoint. A valid UUID and reviewed
notice are mandatory to start the invited build; the form becomes available when buy_signup_v2_ready confirms both triggers after migration 005.

When all prerequisites are ready, set BETA_ACCESS_MODE=invited, save/redeploy,
and enable new email/password signups in Supabase. Registration is allowed
only for the approved addresses. Verify with a controlled invitation before
inviting more people. Roll back to BETA_ACCESS_MODE=owner AND disable new
Supabase signups to stop the beta. Keep the migration in place.

## 5. Acceptance checklist before sharing with the 10–20 users

Use a test inbox that is NOT a Supabase team account. Invite only addresses
whose owners agreed to participate.

- [ ] Owner can sign in with their existing verified account.
- [ ] Uninvited address cannot create a usable account through Auth, even
  outside the app; an existing uninvited account cannot use the hosted API.
- [ ] Invited tester receives confirmation on their phone and can sign in.
- [ ] A new tester acknowledges all three signup documents before creating an account.
- [ ] Scan runs with fictional symbols only; verify real ticker requests are
  rejected, the five annual periods and price chart display as expected.
- [ ] Practice entry opens, closes at a self-reported gain, loss or zero;
  data is retained after refresh. Test editor, deletion, and country/profile.
- [ ] With two invited test accounts, each can retrieve only their own
  journal and profile (including direct Supabase requests via their tokens).
- [ ] Password reset reaches an external tester; the new password works.
- [ ] Account email change and sign-out work.
- [ ] Revoked tester is denied on the next hosted API call.
- [ ] Phone navigation and forms are readable and do not overflow. Add the
  icon to the Home Screen, then open it again.
- [ ] Every page makes fictional/practice status clear; feedback email works.
- [ ] Rollback to owner mode and disabling new signups works if necessary.

These are real integration checks still to be completed against Supabase,
SMTP and physical phones. Automated tests use mocked authentication, provider
fixtures and static migration checks; they do not execute SQL against the
live project or certify legal compliance.

## 6. Mobile experience and feedback

The app is an online web app with a manifest and approved 192px, 512px and
Apple Home Screen icons. On an iPhone, open the Render HTTPS URL in Safari,
use Share > Add to Home Screen, and open it as a web app when the option
is available. On Android Chrome, use the browser's Add to Home screen or
installation option if offered. No App Store or Play Store download,
offline data cache, service worker, push notifications or broker connection
is included. Free Render hosting may be slow to wake after inactivity.

The dashboard includes a feedback email link. Ask testers to use practice
positions, avoid screenshots with personal details, and report only:
phone/browser, action attempted, what happened, expected behaviour and
suggestions. Do not request real financial results for the fictional-data beta.
Start with one or two people and expand to 10–20 only after the above passes.
