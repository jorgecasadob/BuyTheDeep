# v0.9.0 — Python backend migration (branch only)

**Status:** validation branch. Do not merge to main or switch the running
Render service until the operator approves real-account and deployment tests.

## Architecture and scope

React, Vite, Tailwind, Supabase Auth/PostgreSQL and the existing SQL migrations
remain unchanged. The Python API lives in `backend/` and uses Flask, HTTPX,
and Gunicorn for production. The old JavaScript backend in `server/` is
retained only as a regression oracle during this migration; Express is a
development dependency. Neither `npm run dev` nor `npm start` launches Express.

The HTTP paths, methods, JSON fields, scoring weights, 70-company universe,
24 fictional companies, five-year comparisons, historical price fallback,
rolling request budget and security policies are preserved. The real hosted
data provider cannot be enabled by an FMP key. The frontend and database
already hold the account, language, theme, trading and support features.

No SQL migration, new credentials, email settings or FMP licence change.
Supabase HTTP calls use the public project key and the verified caller's
access token, not a privileged database key.

## Local development (macOS or Linux)

Stop the current development server with Ctrl+C. From a clean v0.8.7 checkout
create a branch (do not change main):

```sh
git switch -c feature/python-backend
```

Apply the migration patch from v0.8.7, then install Node and Python dependencies.
Use Python 3.12 (the test environment uses 3.12.16; other 3.12 patch releases
are expected to work).

```sh
python3 --version
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements-dev.txt
npm ci --include=dev --include=optional
npm test
npm run lint
npm run lint:python
npm run format:check
npm run build
npm run dev
```

Open the normal Vite URL. The Flask server starts on port 3001 and Vite proxies
`/api` traffic to it. Keep the existing `server/.env`; the Python server reads
the same settings and local quota records. It never uses the Flask debugger or
automatic reloader. Stop both servers using Ctrl+C.

## Review checklist before merging

See the [release validation report](python-release-validation.md) for completed
automated checks, browser test setup, and outstanding real-service verification.

- All existing JavaScript tests and the Python suite pass.
- Python parity tests compare all 24 demo reports, all daily price histories,
  scanner scores and ranking, missing/negative financials and strategy constants.
- Python HTTP tests verify anonymous denial, verified identity, risk gating,
  expiry, invitation revocation, authorisation failures and sanitized errors.
- With your actual account, test sign-in, account recovery, account editing,
  both languages, both themes, and navigation. The client has not changed.
- Test one authorised local FMP quote/report and historical chart, subject to your
  remaining request allowance. Do not repeatedly start a fresh market scan.
- Record and close a **practice** entry; check the journal and performance
  results. Avoid altering existing actual trade entries to test the branch.
- Test an isolated hosted demo with actual Supabase credentials; confirm that
  login, password recovery, account access, invitations and demo scan work.
- Only after approval, review the branch diff and merge with main. The old
  Express tests can be removed or reorganised in a later cleanup, after the
  migration is accepted.

## Hosted candidate (do not change the live service yet)

Run the already-built frontend locally in the same synthetic production mode:

```sh
npm run build
npm start
```

Use the existing Supabase config and beta owner settings in `server/.env`.
The default local port is 3001, and local preview binds to loopback. The server
uses one Gunicorn process with eight threads. This intentionally keeps shared
in-memory scans and caches single-process; do not increase the worker/process
count or run multiple replicas without shared coordination/storage.

The included Dockerfile is a candidate for a separate staging deployment:
Node builds only the frontend, then a Python image serves it and the API.
The final image has no Node/Express runtime, no local data, and no credentials.
Production host binds all interfaces and Gunicorn uses the platform's PORT.
Retain existing environment variables and the health check at `/healthz`.
Do not add an FMP key to hosted staging. The existing Render Node build command
does not install Python dependencies, so a migration deployment requires a
reviewed runtime/build change. The Docker configuration awaits a container
build and staging test; it is not evidence that the existing service can deploy
this branch unchanged.

The deployment must remain owner-only or invitation-only with fictional data.
Before a merge, decide how to deploy and roll back so that automatic deployment
of main cannot inadvertently replace a working service with incompatible
settings. Never modify production merely to run the branch experiment.

## Rollback

Stop the development process and return to `main` when needed. The Python
virtual environment and local server settings are ignored by Git. The same
local quota and scanner cache files are preserved. The existing hosted
deployment remains unaffected as long as main and its service settings are
unchanged.
