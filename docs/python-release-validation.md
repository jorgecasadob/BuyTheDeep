# Python migration — release candidate validation

Status: **automated checks passed; merge approval pending**.

This candidate is based on v0.8.7. Production remains on the original Express
backend. The branch does not alter the SQL migrations, credentials, Render
settings, or the investment strategy.

## What was improved

- All Python and React source follows the existing Ruff and Prettier formatting.
- Module summaries and block-level comments identify provider adapters, financial
  calculations, scanner stages, authentication, security gates and route groups.
- The scanner now uses a shrinkable single-column layout on phones. Browser
  testing found horizontal overflow (399px content on a 390px viewport); the
  corrected version fits the 390px and 320px test viewports.
- A repeatable browser suite exercises the compiled app via the actual Flask
  server, not a stand-in frontend.

## Automated results

Validated on 17 December 2026 in an isolated development environment.

| Check | Result |
| --- | --- |
| JavaScript reference and frontend tests | 92 passed |
| Python regression and parity tests | 83 passed |
| Browser feature groups (Chromium) | 9 passed |
| Python lint and formatting | Passed |
| JavaScript lint and formatting | Passed |
| Production frontend build | Passed (bundle-size warning remains) |
| Gunicorn hosted startup, health and anonymous denial | Passed |

The browser checks use the real compiled React UI, Flask, and Supabase client SDK.
Only the external Supabase HTTP responses are simulated. The hosted app uses the
built-in fictional provider; no stock market API requests, actual emails, live
database changes, or personal credentials are used.

### Browser feature matrix

| Feature group | Verified |
| --- | --- |
| Public authentication | Login form; incorrect password; anonymous API denial; English/Spanish; dark/light preference survives reload |
| Account security | Valid sign-in; explicit current risk acceptance; saved acknowledgement; decline and sign-out; demo warning |
| Opportunity scanner | Completed synthetic scan; 10/20 controls; refresh; ranked candidates |
| Company research | Scanner-to-research navigation; individual quote; complete report; historical line chart; five fiscal years |
| Trading journal | Open actual and fictional practice records; close; edit gains/losses; separated performance; year/month filters; persistence after reload; cancel and delete |
| Help and navigation | Logo returns home; user guide links; account help, bug report and feedback mail links |
| Account settings | Save name, age, country and sex; request email change; sign out |
| Password recovery | Request; simulated email recovery link; change password; sign in using new password |
| Mobile and invitations | Rejected uninvited registration; invited registration and simulated confirmation; separate user journals; risk decline/reacceptance; mobile navigation and report at 390px; Spanish and light mode; layout at 320px; membership revocation |

The test harness is under `tests/browser/`. It starts a loopback-only server,
with no access to the actual Supabase project. All test identities and trades
are discarded when the process exits. It is not part of the production Docker
image and must never be exposed publicly. Browser confirmation and recovery links
are simulated; the tests do **not** establish that the real mail provider or SQL
authorization policies work.

## Reproduce the checks

After installing the branch's normal development dependencies (see the migration
guide), the routine commands are:

```sh
npm test
npm run lint
npm run lint:python
npm run format:check
npm run build
```

The optional browser suite requires a Playwright Chromium installation:

```sh
npx playwright install chromium
npm run test:browser
```

Alternatively, set `CHROMIUM_PATH` to an existing compatible Chromium executable.
The browser suite builds the client, launches Python and Chromium, runs the
isolated flows, then terminates both. It does not read `server/.env`.

## Release gates still to complete before merging

1. On the Python branch, use the actual Supabase configuration locally. Confirm
   existing account login, the real recovery email and link, registration and
   verification with a separate invited test account, and email-change
   confirmation if required.
2. Confirm database row-level security using two separate test accounts against
   the actual database. Record and close a practice position, reload, and confirm
   the record belongs only to its creator. Do not edit actual historical trades.
3. On a real iPhone (Safari) and Android (Chrome), check navigation, both themes,
   both languages, financial reports and the home-screen web app installation.
   Chromium emulation is not a substitute for Safari or device testing.
4. If the FMP allowance permits, run one authorised local quote, company
   analysis and history check. Do not repeat automatic live scans or expose live
   FMP data to testers without the necessary permissions.
5. Build the production Docker image and run a separate hosted staging demo with
   actual auth configuration. Review the Render build/start configuration and
   rollback procedure. The existing Node deployment cannot automatically start
   the Python runtime with its current commands.
6. Obtain operator approval before merging the branch into main or deploying it
   to the live service.

No changes to main, live Render, or the production Supabase database are needed
for the isolated automated checks.

## v0.9.2 signup migration checks

With PostgreSQL 14 or later installed locally, make sure `initdb`, `pg_ctl`
and `psql` are on PATH. Run as an ordinary user from the repository root.

```sh
.venv/bin/python tests/sql/run.py
```

The runner creates a temporary cluster using a private Unix socket, ignores
PostgreSQL connection environment variables and disables TCP. It applies the
real schema and migrations to a minimal Auth fixture. It checks legacy accounts,
invalid acknowledgements, invitation rollback, receipt permissions, successful
signup, deletion and readiness when either trigger is disabled. It stops the
cluster on exit. This separate check complements `npm test` and the browser suite.
Use the [private beta checklist](private-beta.md) to verify actual Supabase
email delivery, confirmation and API access before inviting testers.
