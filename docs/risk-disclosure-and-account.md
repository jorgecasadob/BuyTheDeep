# v0.7.2 — Risk disclaimer and account settings

## Migration (existing project)

Run `supabase/003_risk_disclosure_and_sex.sql` once in Supabase SQL Editor,
after the country and Trading Log migrations, **before** deploying this
release. The migration preserves all existing accounts and trades.
There are no automatic acknowledgements or inferred demographic values.
It is safe for the older v0.7.1 application to continue running during setup.

To verify the new schema, run:

```sql
select
  to_regclass('public.risk_disclaimer_acceptances') is not null as disclaimer_exists,
  coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.risk_disclaimer_acceptances')), false) as security_enabled,
  exists(select 1 from information_schema.columns where table_schema='public' and table_name='profiles' and column_name='sex') as sex_exists,
  to_regclass('buy_admin.audience_by_sex') is not null as audience_stats_exists;
```

All four results should be true.

George has explicitly identified his sole existing account as male. After
verifying it is the only account, the following separate, project-specific
query sets his response (only when both tables contain exactly one account
and the existing response is unset). Do not run this query for other projects.

```sql
update public.profiles
set sex = 'male'
where sex is null
  and (select count(*) from public.profiles) = 1
  and (select count(*) from auth.users) = 1
  and id = (select id from auth.users limit 1);
select id as owner_account_id, username, sex from public.profiles
where (select count(*) from public.profiles) = 1
  and (select count(*) from auth.users) = 1;
```

Confirm the returned username is yours. In Render > Environment, add
`BETA_OWNER_ID` with that exact UUID as the value. Keep the existing
`BETA_OWNER_EMAIL`; the UUID takes priority in v0.7.2. The old release ignores
the new variable. No additional key, database password or paid service is
required. Do not select a different user's ID. The owner-only deployment
remains fictional-data-only, and registration remains disabled there.

## Acknowledgement

The wording is visible on the sign-in/registration screen. Every account
must actively tick the acknowledgement and select Accept and continue
after verified sign-in; decline signs out. The market API protects all
research routes independently of React. The Trading Log remains protected
by its own existing owner-only RLS; users may access their own existing
journal rows through the database under those policies. The UI does not
mount the app until the acknowledgement is saved. The logged-in footer
makes the notice available again at any time.

Database-generated timestamp, authenticated user ID and version are stored in
an append-only (for ordinary users) row. Users can read their own acceptance,
insert only the current version and cannot modify another account or timestamp.
The record is removed with a deleted account through the foreign-key cascade.
The user ID and timestamp are personal data; the record is evidence of an
acknowledgement action, not proof of actual reading, consent to unrelated data
use, or a waiver of mandatory rights. Archive each wording version with the
source release. For any future wording change, add a new permitted version
through a migration and change the version in src/lib/risk-disclosure.js.
Existing acknowledgements will remain, but the new version is mandatory.

## Account settings and demographics

Open the username menu > Account settings. Edit name, surname, username, age,
country of residence and optional sex (Male/Female). Names, usernames, age and
country constraints are unchanged. Existing accounts without an answer remain
blank until they choose one. No record is guessed. The age is still
self-reported, not verified. Editing or clearing sex changes the current
profile response used by the aggregate query; original signup metadata may
remain in Supabase Auth until it is updated or the account is deleted.

The administrator can run the following in the SQL Editor:

```sql
select * from buy_admin.audience_by_sex;
```

It shows total profiles, male profiles, female profiles and not-provided
profiles. These are counts of registered profiles, not active or unique real
people. Do not expose this schema through the Data API; small groups can be
identifying, so do not publish these counts for small cohorts. Users may
only edit/read their own profile; no extra personal fields are collected.
The demographic field is voluntary and solely for internal audience
statistics. It is not consent for sale, marketing, or individual profiling.

Email is managed by Supabase Auth, not duplicated in the profile. Enable
Secure email change in the email authentication provider, configure working
SMTP and allowed redirect URLs, and confirm both addresses when required.
The hosted owner account email-change form is enabled only with the stable
owner UUID configured; otherwise it is locked to avoid losing access. Do
not change your email locally until the hosted service is UUID-restricted.
The confirmed change is reflected on the next sign-in or reload. Password
change continues to use the existing recovery flow.

## Validate before inviting testers

- Test on a phone: first login requires acknowledgement; accepting unlocks all
  tabs; sign out/relogin or use another device without another prompt for the
  same version. Decline signs out. Review the disclosure in the footer.
- In account settings edit and reload, verify the profile persists, test
  optional sex blank/male/female, and confirm admin counts. Verify two
  test accounts cannot view or edit each other's details or acceptances.
- Test email change only with mail delivery configured and owner UUID set.
  Confirm the new address works and the old one no longer signs in.
- This is draft legal wording, not a substitute for review by Spanish/EU
  financial-regulatory and consumer/privacy counsel. A disclaimer alone
  does not prevent a service or communication from being legally classified
  as advice or investment recommendations. Review actual scanner output,
  targets, conflicts, methodology, data rights, Terms of Use, privacy
  notice, lawful bases, data retention and account-deletion process before
  inviting external users or monetising.

References:
- https://www.esma.europa.eu/press-news/esma-news/requirements-when-posting-investments-recommendations-social-media
- https://www.cnmv.es/webservices/verdocumento/ver?t=%7Bb4ec2661-4e18-4bb9-a6aa-ed5315c4c730%7D
- https://commission.europa.eu/law/law-topic/data-protection/information-business-and-organisations/principles-gdpr_en
- https://supabase.com/docs/reference/javascript/auth-updateuser
