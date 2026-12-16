# BUY THE DEEP.

*Find value in the dip.*

Mobile-first stock research application in JavaScript, React, Vite, Tailwind CSS
and Express. The current development build retrieves market data and computes auditable
single-company analysis plus an automatic curated large-cap opportunity scanner. It does not yet produce confirmed strategy matches.

## Run locally

**v0.6.0 requires a configured Supabase project and authenticated profile.**
Follow [docs/authentication.md](docs/authentication.md) to create the profiles
table, configure email verification, and add the public project settings to your
existing server environment. Market-data routes fail closed until authentication
is configured. The updated SDK dependency requires `npm ci --include=optional`.


Requires Node.js 22.12+ (we recommend Node.js 24 LTS) and npm. With nvm:

```sh
nvm use 24
npm ci --include=optional
```

Create a personal FMP test account using
https://site.financialmodelingprep.com/developer/docs/quickstart and acquire your
API key. Do not share the key in chat or commit it to Git.

```sh
cp server/.env.example server/.env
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
data-use terms; do not redistribute them. Both the Express and Vite development servers run
from one command; stop them with Ctrl+C.

Verify the production frontend build, code checks, and server tests:

```sh
npm run lint
npm test
npm run build
```

## Hosted preview (v0.7.0)

`npm start` serves the built Vite frontend and Express API on the same origin.
It requires the existing Supabase public configuration and
`BETA_OWNER_EMAIL`. The hosted preview is restricted to that verified account,
uses only clearly labeled fictional data, and never invokes the FMP API.
See [docs/deployment.md](docs/deployment.md) for the free Render setup and
remaining external-beta requirements.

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
server/          Express backend, FMP adapter, environment template and tests
docs/            strategy and milestones
```

## Source control

Private repository: https://github.com/jorgecasadob/BuyTheDeep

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
