# v0.8.0 — invite-only, fictional-data mobile beta

**Owner preview remains the default.** Do not activate external access until
the migration, external email delivery, privacy review and controlled tests
below are complete. No FMP key or real market data belongs on Render. The
existing local personal research mode is unchanged. The hosted demo still
contains 24 fictional companies, not actual market recommendations.

## 1. Save the approved branding and install v0.8.0

From the existing project directory, confirm the approved v0.7.5 branding
is committed and pushed, then apply the v0.8.0 patch and run the test suite,
lint and production build. Double-check that server/.env is ignored.
Do not place invite addresses, email credentials or a secret Supabase key in Git.

```sh
git status --short
git check-ignore server/.env
git apply --check ~/Downloads/buy-app-v0.8.0.patch
git apply ~/Downloads/buy-app-v0.8.0.patch
npm test && npm run lint && npm run build
```

Keep Render in owner mode with new signups disabled in Supabase while preparing
the database. The patch can be deployed in owner mode without opening signups.

## 2. Install the private invitation table and triggers

In the same Supabase project's SQL Editor, execute the entire migration
[supabase/004_private_beta.sql](../supabase/004_private_beta.sql) once, AFTER
the existing 003 migration. It creates private invitation rows and an atomic
auth.users trigger; it does not change existing profiles, trading logs or
acknowledgements. The trigger affects ALL new Auth user creation in this
dedicated project, including direct signup requests and administrator-created
users. Do not apply it to a shared Auth project with other apps.

Verify with this read-only query:

```sql
select
  to_regclass('buy_admin.beta_invitations') is not null as invitation_table_exists,
  (select relrowsecurity from pg_class
   where oid = to_regclass('buy_admin.beta_invitations')) as security_enabled,
  public.buy_beta_signup_ready() as signup_gate_ready;
```

All three should be true. Never grant the client roles access to the private
invitation table or expose buy_admin via the Data API. The two public RPCs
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
notice are mandatory to start the invited build; the client hides registration
until the migration's public readiness RPC confirms the trigger is enabled.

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
- [ ] A new tester sees and accepts the risk disclosure before research.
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
