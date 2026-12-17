# BUY server — reference implementation

**For v0.9.0 the active backend is `../backend/` (Python/Flask).** This folder
retains the v0.8.7 Express source and tests solely for parity checks, plus the
existing ignored `.env` and local cache files. Do not start the JavaScript
server alongside Flask. The reference instructions below describe v0.8.7;
use [the migration guide](../docs/python-migration.md) for current setup.

The FMP API key remains on the server.

1. Copy `.env.example` to `.env` within this folder.
2. Open `.env` on your own computer and enter your FMP API key.
3. From the project root, run `npm run dev` (starts Express and Vite together).
4. Open the Vite localhost URL and request an AAPL quote.

Endpoints:

- `GET /api/status` gives the provider name and whether a key is configured; it
  does not verify connectivity.
- `GET /api/quote?symbol=AAPL` makes a server-side FMP request and returns
  only selected quote fields. A successful response proves connectivity.

- `GET /api/analyse?symbol=AAPL` retrieves up to eight data sets and returns a
  five-year company report with provisional, auditable score components. Reports
  are cached for 15 minutes. Ownership is explicitly unavailable and no full
  qualifying score is produced.

The client uses documented `stable/quote` and falls back to
`stable/historical-price-eod/light` on plan restrictions. Latest historical
prices are always explicitly labelled end-of-day. The API caches successful
results for 60 seconds and deduplicates simultaneous requests. It reports
missing keys, rate limits, access errors and malformed data without disclosing
provider URLs or secrets. Market timestamps and retrieval times remain separate.

Tests use synthetic fixtures to verify behaviour; a real quote requires your own
valid FMP API key and network access. The development server binds to loopback only. See the security and deployment notes below.

Docs: https://site.financialmodelingprep.com/developer/docs/quickstart

## v0.5 local autonomous scanner

- `POST /api/scan` starts or reuses the shared scan; `GET /api/scan` returns progress, coverage and cached results. No client-supplied symbols. The scan is not repeated for 24 hours after start, including interrupted scans; the next eligible time is reported.
- `GET /api/history?symbol=AAPL` retrieves daily closing prices, requesting 20 years and falling back to five on restricted/unavailable ranges. Results retain actual dates and are cached for six hours per process.
- The 70-symbol universe and default thresholds live in `server/lib/universe.js`. Coverage is measured, not assumed.
- The app limits locally logged outbound calls to 230 in a rolling 24 hours, persisted in `server/.request-budget.local`. Other clients' calls are not counted. The quote-only scan intentionally avoids EOD-only fallback requests, which lack screening fields.
- Last completed or interrupted scan persists in `server/.market-scan.local`. Neither local file contains the API key; both are ignored by Git. No public sharing or deployment is authorised by a personal FMP test account.

## v0.6 authentication

All market endpoints now require a verified Supabase bearer token and the user's own valid profile. `GET /api/auth/config` is the only public API route and returns only the public project URL/publishable key (or configured: false). `GET /api/account` returns the authenticated user's profile. Configure `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in the existing ignored server/.env; see docs/authentication.md and supabase/schema.sql. Authentication fails closed. Never use a secret or service-role key.


## v0.7 hosted preview

See [docs/deployment.md](../docs/deployment.md). The hosted server serves only
the built frontend files, provides a public health check, restricts all market
routes to the verified owner email, and uses synthetic examples exclusively.
Local live data caches and request budgeting are unchanged.
