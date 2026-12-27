# Single registration and welcome email

This optional mode supersedes manual invitations for new applicants. Keep the existing
Supabase project and hosted invited mode. Only the hosted owner sees Beta applications.
The owner must also be the verified reviewer pinned in the private database table.

## Rollout

1. Test on a branch first. Keep email confirmation required. Pause new Supabase Auth
   signups before changing the versioned policy. Review both languages and the manual
   deletion commitment. Pending Auth accounts and profiles now exist before approval.
   Anyone with the site address can submit an application when enabled. Review Auth
   rate limits and monitor signups. This does not impose a 20-person cap.
2. Run only supabase/008_applications.sql after 007, once, in a fresh SQL editor.
   This installs the new receipt version and leaves new applications disabled.
   Deploy the matching app. Set BREVO_API_KEY as a server-only Render secret using
   a fresh Brevo transactional API key, separate from the SMTP key in Supabase.
   Never prefix it with VITE_ or put it in Git. Keep BETA_ACCESS_MODE=invited,
   BETA_PRIVACY_REVIEWED=true after review, and BETA_OWNER_ID unchanged.
3. In a private SQL editor run the following once. Substitute the verified Render
   BETA_OWNER_ID locally. This example cannot run without a valid UUID. Never use
   a tester ID. Check that the one returned UUID matches your own account.

```sql
insert into buy_admin.review_config(reviewer,accepting)
select id,true from auth.users
where id = 'REPLACE_WITH_OWNER_UUID'::uuid and email_confirmed_at is not null
returning reviewer,accepting;
```

4. Refresh the owner's session and open Beta applications to verify it loads.
   Check the deployed Register screen shows "Register once". Re-enable Supabase
   email signups. Test with a new address without any prior invitation or account.
   An existing active invitation still pre-approves its recipient, skipping this queue.
   Earlier email-only requests created no accounts. Ask those applicants to register once.
5. Confirm the test email. Verify pending access cannot use the app. Refresh the
   owner's queue and choose Approve & welcome. Approval immediately enables access.
   The message goes to the verified address in the selected signup language.
   Confirm delivery in Brevo and sign in with the original credentials.
   No password, recovery token, or login session is emailed.

## Operations

Brevo acceptance is not proof of inbox delivery. If a timeout or interrupted response
leaves a retry, check Brevo transactional logs before retrying after two minutes.
Retry may send a duplicate if Brevo accepted a previous attempt. If already accepted
but unrecorded, verify the recipient and mark welcomed only after checking the logs.
Only the initial approval sends automatically. A rejected or unverified submission
never receives a welcome message. No decline message is sent.

The queue lists verified applicants whose email still matches their application.
To decline or withdraw, verify the exact pending ID and remove that pending account
in Supabase Auth within 30 days, including related correspondence. This is manual.
Review unconfirmed, stale or email-changed accounts separately. Do not delete the
owner or an existing member. Revoke active members using docs/private-beta.md.

Pause new applications with the following command and refresh the page.
Existing pending applicants remain available for review. Previously invited signup
and email requests resume. To stop all registration also disable Supabase signups.

```sql
update buy_admin.review_config set accepting=false returning accepting;
```

Do not revert the UI alone to a different policy version. Keep signups paused
if reverting. Existing receipts and membership remain intact.

## WhatsApp group access

For a private testing group, keep invited mode, email confirmation, the existing
application workflow and the three registration agreements enabled. Apply
`supabase/012_group_invite.sql` once after 008. Deploy the matching client before
sharing a link. In a private Supabase SQL editor run:

```sql
select buy_admin.new_group_link() as whatsapp_link;
```

Share the complete result only with the group. Anyone with the link can use it.
A new visitor opens Register directly. After signup they confirm their email
and can sign in without a manual review or a separate approval email. Existing
members use Sign in. Pending applicants still need their original review.
The ordinary homepage and existing individual invitations keep their usual rules.

The link accepts up to 20 new registrations for seven days. Each successful
account creation uses one place, including unconfirmed accounts. A failed
transaction returns the place. The deadline limits signup only. This feature
does not impose a subscription trial or expire existing memberships.

Running the link query again invalidates the previous link and starts a fresh
seven-day window with the remaining places. To close the link immediately:

```sql
update buy_admin.group_invite set expires_at = now() where singleton;
```

To check capacity without displaying the link:

```sql
select remaining, expires_at from buy_admin.group_invite;
```

Check one new account in a private browser before distributing the link.
Verify confirmation delivery, guest navigation and the absence of manager
controls. Keep the link out of public docs, source control and screenshots.

## Optional WhatsApp feedback

In Render, set the server environment variable `BETA_WHATSAPP_NUMBER` to an
international number including the country code. Save and redeploy. Remove
the variable and redeploy to hide the link, or replace it to change recipients.
Keep the number out of Git and client build variables.

In invited mode, members who have acknowledged risk can see the number and
can copy or forward it. The Support link opens an editable English or Spanish
draft in WhatsApp. The visitor chooses whether to send it. The app adds no
profile, device or trading data to the message.
