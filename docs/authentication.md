# Account setup — BUY THE DEEP v0.6

## What the account system does

Supabase Auth handles email/password signup, confirmation, sign-in, session
refresh, password reset and sign-out. The app uses the official Supabase JS SDK.
The database stores a user's first name, last name, self-reported age and unique,
case-normalised username in `public.profiles`. Email and password management
remain with Supabase Auth; the app does not store passwords or copy emails into
the profile table. The initial prototype is for adults (ages 18–120) only.
A self-reported age is not identity or age verification.

The Express server checks a verified, email-confirmed Supabase session and its
matching profile before **every** data API route. The public auth-config endpoint returns only the public Supabase URL and publishable key, plus the hosted registration availability flag. Auth verification is cached
in server memory for at most 30 seconds, never beyond JWT expiry. Profiles are
protected with row-level security; users can read only their own profile and
can update only their own country after the v0.6.1 migration. Local development remains loopback-only.

## Connect a new Supabase project

1. Open https://supabase.com/dashboard. Choose a **new, separate** project named
   `BuyTheDeep`, in an appropriate EU region. Keep your database password
   private. The Free plan allows two active projects; do not overwrite or delete
   an existing project with important data to make room.
2. Before registering any users, go to **SQL Editor > New query**. Open the
   project's `supabase/schema.sql`, copy it into the SQL Editor, and click Run.
   This creates the profiles table, unique username constraint, read policy and
   auth signup trigger as one transaction. Run it once in the new project.
   Then apply migrations 001, 002 and 003 in order. For invited enrollment
   follow the [private beta setup](private-beta.md) after creating the owner.
3. In the Supabase project, open **Connect** or **Project Settings > API Keys**.
   Copy the Project URL (`https://<project-ref>.supabase.co`) and the current
   **publishable key** (`sb_publishable_...`). A database password, secret key,
   and legacy service-role key are NOT required.
4. Add those two lines to your **existing** `server/.env`, preserving the FMP
   key and port already there:

   ```dotenv
   SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_KEY
   ```

   The server serves only the public key to the browser. Do not copy the FMP key
   into a frontend environment variable. Do not commit `server/.env`.
5. In **Authentication > URL Configuration**, set the Site URL to
   `http://localhost:5173` and add `http://localhost:5173` to permitted redirect
   URLs for local testing. Email/password should be enabled. Keep email
   confirmation enabled and set the minimum password length to 12 in the
   authentication provider settings. When deploying, use the actual HTTPS
   production URL and update the allowlist accordingly.
6. Install the new dependency and start the app:

   ```sh
   npm ci --include=optional
   npm run dev
   ```

7. Local research mode requires an existing account. For a fresh project
   provision the owner through a trusted Supabase Auth admin client before
   migration 004. Supply `user_metadata` with `first_name`, `last_name`,
   `age` (18–120), `username` (3–24 lowercase letters, digits or underscores)
   and `country_code` (two-letter country code). The profile trigger requires
   these fields at creation. Keep admin credentials outside the app. Verify
   the owner's email and profile, then test sign-in, risk acceptance, sign-out
   and password reset. Keep public signups disabled during setup.

## Before inviting the 10–20 users

- Configure a custom SMTP provider for verification and password resets.
  Keep email verification enabled. Supabase's built-in email service cannot
  send messages to ordinary external beta testers.
- Use Flask to serve the compiled React frontend and API on the same HTTPS
  origin. Keep owner-only mode until migrations 004 and 005 are verified.
  Follow the [invitation checklist](private-beta.md) for enrollment.
- Provide a privacy notice and account-deletion process; do not collect
  unnecessary personal information. Review the purpose and retention of age.
- Agree the appropriate market-data display/redistribution rights with the
  provider before sharing live FMP data with other people. The free personal
  key is for personal development, not commercial or shared data display.
- Review financial-regulatory requirements and validate the scoring strategy.
  This version provides research tooling, not validated investment advice.
- Optimise the FMP scanner's data caching and resumable scans; the current
  rolling local request budget and daily shared scan are still in place.

## Security notes

Never use a service-role or secret key in this app. The backend verifies the
bearer token with Supabase before using the authenticated user's ID and
row-level-security restricted profile. The official SDK stores the browser
session, not the password; production should include a strict content security
policy, HTTPS and a security review. No real Supabase account credentials are
required for automated tests; live signup/confirmation must be tested on a
configured project.

The database migration assumes a new project with no pre-existing auth users.
If it fails, do not delete existing tables/users. Read the error and fix the
schema before attempting another migration.

## v0.6.1: country of residence and recovery

For an **existing** v0.6.0 project, execute only `supabase/001_country.sql` in
the SQL Editor **before** running the updated app. The migration adds a country
field and permits authenticated users to update only their own country;
it preserves existing users, passwords and other profile details. For a brand-new
project run `schema.sql` first and then `001_country.sql`.
New registrations select their country of residence from the ISO 3166-1
country/territory list; prior users can add or edit it through their account menu.
Country is self-reported, not inferred from IP or location.

The recovery flow now distinguishes a recovery link from an ordinary sign-in,
shows the account being recovered, asks users to confirm the new password and
presents an explicit success screen. To test: sign out, select Forgot password,
request a reset for the verified project-team email, click the newest email link
on this Mac, enter/confirm a different password, then sign out and sign in with
that password. Leave the allowed callback at `http://localhost:5173`. If no email
arrives, check spam and the Supabase Auth logs; the default email service is
restricted to two emails per hour and project-team addresses. Live email
delivery has to be tested on a configured project.

Country is collected to understand the beta audience's regional distribution.
No phone number, IP-location lookup or resale feature is added. Before any
external beta, establish the applicable privacy notice, lawful basis, retention,
and user-rights process. Any new data-use or sharing purpose requires a separate
lawful-basis and compatibility assessment; prefer anonymised aggregate
statistics over sharing individual records.

For the owner-only hosted demonstration, follow [deployment.md](deployment.md). Do not enable external signups until the remaining beta requirements have been addressed.

## v0.7.2

Apply the [risk disclaimer and account settings migration and setup](risk-disclosure-and-account.md) before running v0.7.2. Existing profiles and Trading Log entries are preserved.
