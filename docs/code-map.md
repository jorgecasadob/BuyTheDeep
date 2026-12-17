# Developer guide and code map

Buy the Deep separates the user interface, research services, identity and stored trading
records. Start with the entry points, then follow the feature into its own component or service.

## Architecture

| Layer | Technology | Responsibility |
| --- | --- | --- |
| Frontend | React, JavaScript, JSX, Vite, Tailwind CSS | Screens, navigation, preferences, forms and charts |
| Backend | Node.js, Express, JavaScript | HTTP API, access checks, market-data retrieval, screening and analysis |
| Database and identity | Supabase Auth and PostgreSQL | Accounts, profiles, invitations, risk acknowledgements and trading records |
| Market data | Financial Modeling Prep (FMP) | Local research data, subject to provider access and request limits |
| Hosted preview | Render, Express, synthetic provider | Serves the built app and fictional research data; access depends on beta configuration |

The current backend is JavaScript, not Python. Switching to Flask or another Python
framework would be an independent architectural change, rather than a formatting task.

## Frontend: `src/`

| File or directory | Purpose |
| --- | --- |
| `main.jsx` | Mounts React and the appearance, language and authentication providers. |
| `App.jsx` | Dashboard layout, navigation and coordination between research and the journal. |
| `components/AuthGate.jsx` | Sign-in, registration, recovery and access workflow. |
| `components/AccountSettings.jsx` | Editing account settings and email. |
| `components/OpportunityScanner.jsx` | Automatic market scan, ranked results and research actions. |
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

## Backend: `server/`

| File or directory | Purpose |
| --- | --- |
| `index.js` | Server startup and runtime configuration. |
| `app.js` | API construction, routes and ordered authentication/risk middleware. |
| `lib/hosted.js` | Production static-file hosting and hosted demo setup. |
| `lib/auth.js`, `beta.js` | Verified Supabase identity, account access and private beta membership. |
| `lib/fmp.js` | FMP HTTP client, response normalization, caching and safe error handling. |
| `lib/demo.js` | Deterministic fictional market-data provider for hosted use. |
| `lib/market-scanner.js`, `universe.js` | Automatic candidate universe, staged screening and shared scan results. |
| `lib/research-service.js` | Collects available research datasets and coordinates the analysis engine. |
| `lib/analysis.js` | Financial comparisons, technical indicators and provisional scoring. |
| `lib/local-cache.js`, `request-budget.js` | Local cache and provider request-budget limits. |
| `test/` | Automated regression tests for calculations, access, persistence and UI contracts. |
| `supabase/` (repository root) | Database schema and ordered SQL migrations. |

## How data flows

1. **Authentication:** React obtains a Supabase session. Protected Express requests carry
   the session access token. The server verifies identity, beta access (where applicable)
   and the current risk acknowledgement before allowing market research.
2. **Research:** scanner or lookup requests enter the Express API, which calls the selected
   provider and research services. Results are returned to React for presentation. Local
   use can request FMP data; hosted mode overrides the provider with fictional data.
3. **Trading log:** the signed-in Supabase client reads and writes journal records under
   database row-level security. The user's own reported returns are summarized locally;
   practice and actual records are kept separate in performance calculations.
4. **Appearance:** language and light/dark preferences are stored locally in the browser,
   independent of financial data and account storage.

## Working on the code

From the repository root, install the locked dependencies:

```sh
npm ci --include=dev --include=optional
npm run dev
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
npm run build
```

The formatting convention is two-space indentation, single-quoted JavaScript,
double-quoted JSX attributes, trailing commas where supported, no optional semicolons,
and a 100-character preferred line width. Keep file/module headers useful: explain
the responsibility, inputs, boundaries and non-obvious decisions. Add section comments
to clarify multi-stage operations and security constraints, not to repeat each line.

Keep formatting-only work separate from behavior changes so reviewers can compare
functional changes easily. Never commit `server/.env`, provider credentials, access
tokens, caches, downloaded patches or build artifacts. Database migrations that have
already been applied should remain unchanged; use a new migration for schema changes.

For operational details, see [Deployment](deployment.md), [Authentication](authentication.md),
[Private beta](private-beta.md), [Strategy](strategy.md) and [Trading log](trading-log.md).
