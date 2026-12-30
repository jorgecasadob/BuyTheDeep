# Developer guide and code map

Buy the Deep separates the user interface, research services, identity and stored trading
records. Start with the entry points, then follow the feature into its own component or service.

## Architecture

| Layer | Technology | Responsibility |
| --- | --- | --- |
| Frontend | React, JavaScript, JSX, Vite, Tailwind CSS | Screens, navigation, preferences, forms and charts |
| Backend | Python, Flask, Gunicorn | HTTP API, access checks, market-data retrieval, screening and analysis |
| Database and identity | Supabase Auth and PostgreSQL | Accounts, profiles, invitations, risk acknowledgements and trading records |
| Market data | Financial Modeling Prep (FMP) | Local research data, subject to provider access and request limits |
| Hosted preview | Render, Gunicorn/Flask, ArchiveClient | Serves the built app and historical equities under the configured beta access policy |

Flask serves the API. The JavaScript implementation in `server/` provides a reference for comparison tests.

```mermaid
flowchart TD
    UI[React client] -->|Sign in| Auth[Supabase Auth]
    UI -->|Session token| API[Flask API]
    UI -->|Personal journal| DB[Supabase Postgres]
    UI -->|Company portfolio RPCs| DB
    API -->|Hosted and local demo| Archive[Historical equities]
    API -->|Local research only| FMP[Financial Modeling Prep]
```

## Frontend: `src/`

| File or directory | Purpose |
| --- | --- |
| `main.jsx` | Mounts React and the appearance, language and authentication providers. |
| `App.jsx` | Dashboard layout, navigation and coordination between research and the journal. |
| `components/AuthGate.jsx` | Sign-in, registration, recovery and access workflow. |
| `components/AccountSettings.jsx` | Editing account settings and email. |
| `components/OpportunityScanner.jsx` | Automatic market scan, ranked results and research actions. |
| `components/Alignment.jsx` | Shows assessed points and maxima from the server report. Missing inputs contribute to neither total. |
| `components/ResearchIdeas.jsx` | Private archive proposals. Members choose their own horizon and the designated reviewer sees aggregate counts. |
| `components/Learn.jsx`, `Crypto.jsx` | Guided topics, the AMD example and simulated crypto charts. |
| `components/QuoteTest.jsx`, `QuotePanel.jsx` | Company lookup and price metrics. |
| `components/CompanyAnalysis.jsx`, `PriceHistory.jsx` | Financial comparisons, strategy checks and historical price chart. |
| `components/TradingLog.jsx`, `TradingPerformance.jsx` | Open and closed positions, reported returns, period filters and performance summaries. |
| `components/Guide.jsx`, `Support.jsx` | User guide and support email actions. |
| `components/RiskDisclosure.jsx`, `BetaPrivacy.jsx` | Risk and privacy notices. |
| `components/Brand.jsx`, `Language.jsx`, `Theme.jsx`, `index.css` | Shared branding, English/Spanish language and light/dark appearance. |
| `lib/auth-client.js`, `account.js` | Supabase client, authenticated requests and account validation. |
| `lib/trading-log-store.js`, `trading-log.js` | Journal persistence, validation and performance calculations. |
| `lib/i18n.js`, `translations-es.js`, `language-context.js` | Translation lookup, Spanish strings and locale context. |
| `lib/theme.js`, `theme-context.js` | Local theme preference and shared appearance context. |
| `lib/scanner.js`, `config/strategy.js` | Screening helpers and strategy configuration. |
| `lib/risk-disclosure.js` | Shared versioned risk-acknowledgement logic used by frontend and server. |

## Backend: `backend/` (Python)

| Module | Responsibility |
| --- | --- |
| `runtime.py`, `wsgi.py`, `gunicorn.conf.py` | Development startup and production WSGI entry point. |
| `app.py` | Flask routes, ordered access checks, error handling and built client hosting. |
| `auth.py`, `beta.py` | Verified Supabase identity, risk acknowledgement and invitation policy. |
| `fmp.py` | HTTP market-data adapter, normalisation, bounded cache and safe errors. |
| `archive.py`, `data/` | Fixed historical equity data for the hosted beta and local demo. |
| `demo.py` | Synthetic fixtures for comparison tests. |
| `reviews.py` | Application review and welcome emails. |
| `news.py` | News feeds and article links. |
| `scanner.py` | Shared background quote and detailed-research stages, ranking and progress. |
| `research.py`, `analysis.py` | Cached research service, financial comparisons, technical indicators and scoring. |
| `storage.py`, `cache.py` | Atomic local persistence, rolling request budget and thread-safe in-flight deduplication. |
| `common.py`, `config.py` | Shared validation, timestamps and strategy/identity constants. |
| `tests/python/` (root) | Python unit, API and comparison tests. |
| `server/` (root) | Frozen Express reference tests, existing environment and local data caches. |
| `supabase/` (root) | Existing database schema and ordered migrations. |

## How data flows

1. **Authentication:** React obtains a Supabase session. Protected Flask requests carry
   the session access token. The server verifies identity, beta access (where applicable)
   and the current risk acknowledgement before allowing market research.
2. **Research:** scanner or lookup requests enter the Flask API, which calls the selected
   provider and research services. Results are returned to React for presentation. Hosted and
   local demo requests use the same dated archive. Only regular local development uses FMP.
3. **Trading log:** the signed-in Supabase client reads and writes journal records under
   database row-level security. The user's own reported returns are summarized locally;
   practice and actual records are kept separate in performance calculations.
4. **Appearance:** language and light/dark preferences are stored locally in the browser,
   independent of financial data and account storage.

## Working on the code

From the repository root, install the locked dependencies:

```sh
npm ci --include=dev --include=optional
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements-dev.txt
npm run dev:demo
```

Format the source files with the project's pinned Prettier version:

```sh
npm run format
```

Before committing, check formatting, regression tests, lint and the build:

```sh
npm run format:check
npm test
npm run lint
npm run lint:python
npm run build
npm run test:browser
```

The formatting convention is two-space indentation, single-quoted JavaScript,
double-quoted JSX attributes, trailing commas where supported, no optional semicolons,
and a 100-character preferred line width. Keep file/module headers useful: explain
the responsibility, inputs, boundaries and non-obvious decisions. Add section comments
to clarify multi-stage operations and security constraints, not to repeat each line.

Python uses Ruff formatting with four-space indentation. Run `npm run format:python` to format the Python code and `npm run lint:python` to check it.

Keep formatting-only work separate from behavior changes so reviewers can compare
functional changes easily. Never commit `server/.env`, provider credentials, access
tokens, caches, downloaded patches or build artifacts. Database migrations that have
already been applied should remain unchanged; use a new migration for schema changes.

For operational details, see [Deployment](deployment.md), [Authentication](authentication.md),
[Private beta](private-beta.md), [Strategy](strategy.md) and [Trading log](trading-log.md).

## Company portfolio

- `src/components/Board.jsx` manages visibility. `CompanyExit.jsx` records executed sales for standalone company positions. Personal trades stay in TradingLog.
- `supabase/011_caroni_exits.sql` upgrades an existing company board with exit_plans and caroni_history. Apply before deploying the client. A fresh database also needs the earlier private company setup.
- `caroni_record_exit` locks the plan and checks the prior fill count. Enter the original swing quantity excluding tracking shares, then record fills in date order. The first sale fixes the opening date and quantity. Final closure consumes the balance and writes one weighted gross USD return. No brokerage order is sent.
- `CaroniHistory.jsx` shows six statement months. Owner statistics cover all calculated rows. Guest history shows only explicitly shared closures. `CaroniGrowth.jsx` is visible only to the manager and uses the latest 21 calculated exits and separate owner-entered account snapshots.

## Private research ideas

Apply `supabase/014_research_ideas.sql` after 013 before releasing this UI. The hosted historical scanner opens the queue on demand. A member can submit a ticker once. Only the reviewer configured in `buy_admin.review_config` can mark a group reviewed. No ideas are published. The selected horizon describes the member’s plan and appears on matching cards after loading the queue.

The database allowlist covers the 20 December 2024 sample only. Recompute it with `backend.scanner.initial_screen` if the archive or rules change. Run `tests/python/test_archive.py` for parity and `tests/sql/run.py` against a disposable cluster for permissions and isolation. Missing fundamentals still need review. Live feeds require separate validation before enabling proposals.
