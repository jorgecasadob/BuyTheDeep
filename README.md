# BUY THE DEEP.

*Find value in the dip.*

Mobile-first stock research application in JavaScript, React, Vite, Tailwind CSS
and a Python/Flask API. The current development build retrieves market data and computes auditable
single-company analysis plus an automatic curated large-cap opportunity scanner. It does not yet produce confirmed strategy matches.

## v0.9.17 — Frozen equity research

The hosted Flask service and local practice mode now scan 70 real stocks at the
20 December 2024 close. The ordinary local FMP configuration is unchanged.
The optional TradingView view runs separately. Crypto practice remains simulated.

Source: [Larxel, S&P 500 Stocks, version 1022](https://www.kaggle.com/datasets/andrewmvd/sp-500-stocks/versions/1022)
on Kaggle, listed by the publisher as CC0. The archive uses sp500_companies.csv
for company details and market cap and sp500_stocks.csv for the 250 trading
sessions after 22 December 2023 through 20 December 2024. The curated universe
excludes SHOP and SPOT and includes JPM and V. Daily rows are date, close,
high, low and volume. Prices are rounded to four decimal places. Closing prices
match the company file to the cent. No missing prices were interpolated.

The scanner calculates the 52-week range, drawdown, EMA21 and ATR14 from these
bars. No annual statements, ownership data or earnings multiples are supplied.
Scores include only available checks. This is a fixed educational snapshot,
not a current investment signal or a historical backtest.

## v0.9.16 — Market cards and User guide

Show real quotes switches the scanner to a fixed watchlist of 10 or 20 US stocks.
The snapshot and price cards share one list of tickers. TradingView renders each
quote independently, so refresh times can differ. The list has no strategy ranking.
Hide quotes restores the practice scanner. No changes to the crypto lesson.

## v0.9.15 — Market snapshot and crypto essentials

In demo mode, Scanner and Crypto offer an optional TradingView market snapshot.
Opening it contacts TradingView directly in a separate frame. Quotes may be delayed.
The widget is display-only and does not supply rankings, charts or journal entries.
The selected tickers are examples. No FMP key or database change is needed.

Learn includes a bilingual crypto guide. Its market cap ranking is a dated example.
Before inviting testers, check that both panels show quotes in the deployed site,
including on mobile. If the embed is blocked, use the direct link below it.

## v0.9.4 — Individual returns and local practice

The Trading Log opens with one bar per closed position, ordered by closing date.
Choose Averages for the previous grouped chart. Both views use the same filters.

On macOS or Linux, stop the development server and run `npm run dev:demo`
to practise with the archived stock sample without FMP requests. Login and
Trading Log writes still use your configured Supabase project. Use Practice
for test trades. Stop the server and run `npm run dev` for normal research.
Each local request leaves the rolling 230-call window individually after 24 hours.
The first available call may not cover a full analysis.

## v0.9.3 — Reliability fixes

Research and trading drafts reset together on scanner selection. Revenue growth
requires adjacent fiscal years and matching currencies. Debt ratios require
matching statement currencies. Network timeouts and unreachable providers
allow a new scan five minutes after stopping. Successful scans and quota
stops keep the daily window. News refreshes preserve unexpired items per feed.

## v0.9.2 — Signup, crypto and news

Invited signup requires three versioned acknowledgements and a configured
privacy notice. Existing users retain the sign-in and risk disclosure flow.
Local personal research and owner preview use existing accounts. See the
[installation and upgrade checklist](docs/private-beta.md) for owner setup
and migration 005. The Crypto tab uses fictional prices. The news ribbon
links to real public releases even in demo mode.

Run `npm test`, `npm run build` and `npm run test:browser` with Node 24.
The [validation guide](docs/python-release-validation.md) covers Chromium
setup and the separate disposable PostgreSQL test.

## v0.9.1 — Interface refresh

The dashboard uses floating glass navigation in dark and light modes. The
account menu closes on outside taps, focus changes and Escape. The home
button gives visual feedback and respects reduced motion. Graphite and silver
notices identify fictional data in demo mode.

Flask runs the API. The Express implementation remains as a regression
reference. See the [migration guide](docs/python-migration.md) and
[validation report](docs/python-release-validation.md) for the v0.9.0 baseline.

## Run locally

**v0.6.0 requires a configured Supabase project and authenticated profile.**
Follow [docs/authentication.md](docs/authentication.md) to create the profiles
table, configure email verification, and add the public project settings to your
existing server environment. Market-data routes fail closed until authentication
is configured. The locked frontend dependencies require `npm ci --include=dev --include=optional`.


Requires Node.js 22.12+ (we recommend Node.js 24 LTS), npm and Python 3.12. With nvm and Python installed:

```sh
nvm use 24
npm ci --include=dev --include=optional
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements-dev.txt
```

Create a personal FMP test account using
https://site.financialmodelingprep.com/developer/docs/quickstart and acquire your
API key. Do not share the key in chat or commit it to Git.

```sh
[ -f server/.env ] || cp server/.env.example server/.env
open -e server/.env   # macOS TextEdit; replace only the empty FMP_API_KEY value
npm run dev
```

Open the localhost URL printed by Vite. The Scanner automatically checks a
curated universe of 70 US-listed businesses, runs a $10B / 15% drawdown prefilter,
and evaluates up to 20 of the largest drawdowns in detail. It shows the top 10 or
20 **assessed** candidates without known failed gates; unavailable or deferred
data is identified under Coverage & exclusions. The universe is not the exact
FMP free-plan whitelist or a complete S&P 500/Nasdaq-100 constituent list.

Open Company research to inspect fundamentals, five-year financials, a simple
daily closing-price history line (requests 20 years, retries five when restricted),
and provisional score components. The chart labels the actual returned date
range. FMP Basic advertises five years and restricted symbol coverage.

The shared scan runs once per rolling 24-hour window when the app is opened,
and saves the last finished scan locally in `server/.market-scan.local`.
A rolling local 230-request budget (in `server/.request-budget.local`) covers
all app-originated FMP calls. Requests from other clients using the same API key
are not counted locally; provider restrictions always prevail. Both files are
ignored in Git. These are development-only caches, subject to the provider's
data-use terms; do not redistribute them. Both the Flask and Vite development servers run
from one command; stop them with Ctrl+C.

Verify the production frontend build, code checks, and server tests:

```sh
npm run lint
npm run lint:python
npm test
npm run build
```

## Hosted preview

`npm start` serves the built Vite frontend and Flask API with Gunicorn on the same origin.
It requires the existing Supabase public configuration and
`BETA_OWNER_EMAIL`. The hosted preview is restricted to that verified account,
uses historical stock inputs and simulated crypto practice charts, and never invokes the FMP API.
See [docs/python-migration.md](docs/python-migration.md) before deploying this branch; [docs/deployment.md](docs/deployment.md) describes the existing Node deployment.

## Trading Log (v0.7.1)

Record actual or practice positions with ticker, opening date, closing date and
self-reported return percentage. Start from the scanner or research report, or
enter a ticker manually; no amount or brokerage credentials are requested.
Apply the new [Trading Log migration](supabase/002_trading_log.sql) before using
the journal. [Trading Log setup and outcome statistics](docs/trading-log.md).

## Risk disclaimer and account settings (v0.7.2)

Apply [the migration](supabase/003_risk_disclosure_and_sex.sql) before running
or deploying v0.7.2. The disclaimer requires a versioned acknowledgement;
account settings allow personal-info edits and secure email-change requests.
See [setup, owner ID and audience statistics](docs/risk-disclosure-and-account.md).

## Structure

```
src/
  components/    React UI components, quote test and display
  config/        provisional strategy settings
  App.jsx        responsive scanner shell
  index.css      styling and design tokens
backend/         Python Flask API, market providers, scanner and analysis
server/          Express regression reference, environment template and local caches
tests/python/    Python regression and parity tests
supabase/        Existing database migrations
docs/            strategy and milestones
```

## Source control

Repository: https://github.com/jorgecasadob/BuyTheDeep

The `server/.env` file is ignored. Always confirm Git is operating in the
BUY project before staging files. Never commit credentials or tokens.

## Roadmap

- M0: private GitHub repository and source structure.
- M1: responsive React/Vite scaffold.
- M2: prove provider connection with a single ticker from a server-side Express API.
  The implementation and fixture-based tests are complete; user's live key test is pending.
- M3: single-company analysis, historical price graph and curated autonomous scanner implemented; ownership and full data coverage remain pending.
- M4: validate the strategy via point-in-time backtests.
- M5: build company details and full scanner dashboard.
- M6: Supabase authentication and protected profiles implemented; live project configuration, private-beta controls, broader persistence and alerts remain pending.
- M7: private beta, then PWA installation support.
- M8: monetisation and native mobile distribution if validated.

See `docs/strategy.md` for current assumptions. Do not rely on this application
for investment decisions. Commercial data rights and applicable financial
regulations must be addressed before public distribution.

### v0.7.3 — Caroni Trading identity

Cosmetic-only release: the original Caroni Trading artwork is included locally
as `public/caroni-trading.webp`. The app uses obsidian black, graphite and
champagne-gold brand tokens and translucent, rounded action controls. Controls
have readable gradient fallbacks, visible focus, disabled states, and respect
reduced-motion preferences. Price gains/losses and screening pass/fail states
retain their semantic colors. The product name remains Buy the Deep, now
displayed with "By Caroni Trading" attribution. No database or environment
migration is required; the v0.7.2 disclaimer and all security boundaries are
unchanged.


### v0.7.4 — Emerald & champagne

The approved circular Caroni Trading emblem and deep emerald (`#009F72`)
accent now appear in the wordmark, primary glass controls, active navigation
and scanner progress. A lighter emerald shade is used for smaller text,
focus indicators, and positive market values for contrast. Champagne gold
remains in the emblem, attribution and neutral price-discount/score details.
Red and amber keep their loss and caution meanings. This is a visual-only
update; no database, environment, screening or access-control changes.


### v0.7.5 — Buy the Deep app mark

The standalone app icon is now the approved all-emerald continuous price
chart and recovery arrow within a champagne-gold rounded-square frame.
It replaces the Caroni panther in the shared header, authentication screens
and browser favicon. Caroni Trading remains the gold text attribution; the
previous artwork is retained in Git history but is no longer shipped publicly.

The local, optimised PNG assets are in `public/` (512px app mark, 64px favicon,
180px Apple touch icon). The icon is also ready for future mobile/PWA work;
this release does not itself add PWA installation or offline functionality.
Only branding changed. No database or environment migration is required.

### v0.8.0 — private invited mobile beta

The hosted app remains owner-only by default and always uses fictional market
data. The optional invited mode includes database-enforced email invitations,
per-request member checks, a draft beta privacy notice with configured contact
details, feedback and mobile Home Screen assets. No real market data, payments
or public registration are enabled. See [the private beta checklist](docs/private-beta.md)
for migration, SMTP, privacy review, guided activation and phone testing. Do
not share the beta link with testers until all prerequisites are satisfied.

### v0.8.1 — Trading Performance

The Trading Log adds equal-weight average return, win rate, mean holding
duration, best/worst trade and interactive period-average results with
year/month filters. Actual and practice results remain separate. The
calculation is not portfolio ROI; no money amounts or market data calls
are needed. See [Trading Log](docs/trading-log.md#v081--trading-performance).
No database or environment changes are required.

## English / Español (v0.8.2)

The EN / ES control is available before login and in the dashboard header.
A new browser uses Spanish if its preferred language is Spanish; otherwise it
uses English. The choice is saved locally on that device, without changing the
account, authentication state, scanner results or trading journal.

The UI, fictional company labels, analysis criteria, account notices, risk
disclosure and beta privacy notice are bilingual. Dates, numbers, countries
and month labels follow the selected language. Spanish return input accepts
decimal commas or points (no thousands separators).

No new environment variables, dependencies or Supabase migration are required.
The translated risk disclosure has the same substantive terms and version;
the operator should review both language versions before inviting participants.
Real company names, provider-supplied descriptions and other arbitrary external
content are not machine-translated. Supabase authentication email templates are
configured independently of the in-app language preference.

For a device smoke test, open the sign-in screen, switch languages with a form
partially filled, reload, sign in, and switch language in Scanner, Research,
Trading Log and Account settings. Verify dates, return values, the risk notice,
and small-screen layout in both languages.

### v0.8.3 — Home navigation

Tap or click the Buy the Deep logo in the dashboard header to return to the
Opportunity Scanner and scroll to the top without reloading the page. A short
bilingual explanation on the scanner home screen introduces the app's research
and trading journal features. The fictional-data notice remains visible in
the hosted beta. No database or environment changes are required.

### v0.8.4 — Strategy introduction

The home screen introduces the app's purpose in a clearly separated, responsive
charcoal panel with gold and emerald accents and the bilingual strategy
philosophy: Buy stocks in trouble, not companies in trouble. A low price alone
does not establish value. The fictional-data warning remains visible.
No data, calculation, authentication or infrastructure changes are included.

### v0.8.5 — Light / dark appearance

Use the Light/Dark button beside EN/ES on the sign-in or dashboard header.
The original dark appearance remains the default. The selected theme is stored
locally on the device and restored on reload, login and sign-out. No database
field, account permission, network call or new dependency is required.
The approved logo is unchanged. The light theme uses warm off-white, white cards,
graphite text, darker emerald and gold accents; warnings and gains/losses retain
their distinct meanings. Both languages, forms, charts and trading performance
use the shared theme tokens. The browser theme colour follows the preference;
the installed web app's static launch/splash manifest remains dark.

For a real device smoke test, toggle before sign-in, fill a form and toggle
again, sign in, navigate between Scanner/Research/Trading Log/Account, verify
positive and negative results and alerts remain readable, reload and sign out.
Repeat on a phone in ES and EN. No Supabase migration or Render setting changes
are needed.

### v0.8.6 — Guide and customer support

The home introduction is shorter. The dedicated Guide tab explains the intended
unleveraged swing-trading philosophy, the scanner's actual provisional filters,
company research, and recording actual or practice positions and returns. Its
illustrative gain and loss are not forecasts; no trading rules, risk disclosure
version, broker integration or market feeds have changed.

Support offers account assistance, bug reports and feedback via email drafts
addressed to the project's public support inbox (`caroni.financials@gmail.com`).
The sign-in screen also has a support link. Messages are sent through the user's
email client; this app does not collect support tickets or send mail itself.
The separate reviewed beta privacy contact remains unchanged. Both new pages
support the English/Spanish switch and shared light/dark theme. No database
migration, environment variable or paid service is required.

### v0.8.7 — Developer readability

Frontend and backend source use a shared, pinned Prettier configuration. Module
headers and section comments explain architecture, data flow and important
implementation boundaries. The [developer guide and code map](docs/code-map.md)
helps new collaborators locate features and follow the code.

Run `npm run format` to format code and `npm run format:check` to verify it.
Prettier is only a development dependency. No application feature, investment
rule, database migration, live-data permission or hosting configuration is
intentionally changed in this release.

### v0.9.0 — Python backend migration (experimental)

The frontend and database are unchanged. Flask replaces Express at runtime;
the Python analysis and scanner are checked against the exact JavaScript
reference. Gunicorn serves the production demo. The single-worker,
threaded configuration preserves shared caching and scan semantics. Python
dependencies and developer tools are pinned in separate requirements files.

Keep this release on `feature/python-backend` until real account, licensed
local research and independent hosting smoke tests succeed. No hosted live
market data, database migration, new Supabase key or mail setting is required.
