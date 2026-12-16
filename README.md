# BUY — Investment intelligence

Mobile-first stock research application in JavaScript, React, Vite, Tailwind CSS
and Express. The current development build retrieves market data and computes auditable
single-company analysis. It does not yet produce confirmed strategy matches.

## Run locally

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

Open the localhost URL printed by Vite. Submit AAPL in stock research to verify the provider connection, or use Analyse
stock to inspect fundamentals, five-year financials and provisional score components. Both the Express and Vite development servers run
from one command; stop them with Ctrl+C.

Verify the production frontend build, code checks, and server tests:

```sh
npm run lint
npm test
npm run build
```

The Vite production output does not include the backend. Deployment and
production reverse-proxy configuration are future milestones.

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

Private repository: https://github.com/jorgecasadob/Buy_D_Deep

The `server/.env` file is ignored. Always confirm Git is operating in the
BUY project before staging files. Never commit credentials or tokens.

## Roadmap

- M0: private GitHub repository and source structure.
- M1: responsive React/Vite scaffold.
- M2: prove provider connection with a single ticker from a server-side Express API.
  The implementation and fixture-based tests are complete; user's live key test is pending.
- M3: single-company analysis engine implemented; ownership data and full-market
  scanner remain pending. A real analysis with George's account still needs confirmation.
- M4: validate the strategy via point-in-time backtests.
- M5: build company details and full scanner dashboard.
- M6: authentication, persistence and alerts.
- M7: private beta, then PWA installation support.
- M8: monetisation and native mobile distribution if validated.

See `docs/strategy.md` for current assumptions. Do not rely on this application
for investment decisions. Commercial data rights and applicable financial
regulations must be addressed before public distribution.
