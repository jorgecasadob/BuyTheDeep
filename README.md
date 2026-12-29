<p align="center">
  <img src="docs/assets/buy-the-deep-mark.webp" width="128" height="128" alt="Buy The Deep logo">
</p>

<h1 align="center">Buy The Deep</h1>
<p align="center"><em>Find value in the dip.</em></p>
<p align="center">
  <a href="https://buythedeep.app/">Open the private beta</a> ·
  <a href="https://buy-the-deep.onrender.com/">Backup URL</a> ·
  <a href="docs/code-map.md">Developer guide</a> ·
  <a href="mailto:caroni.financials@gmail.com">Contact support</a>
</p>

Buy The Deep is a bilingual stock research and trading journal app from **Caroni Trading LLC**.
Explore a price drop, check the evidence behind a ranking and record how a trade played out.
The interface is available in English and Spanish.

## What you can explore

| Area | What it does |
| --- | --- |
| Scanner and Research | Screen 70 stocks, look up a quote or examine the data behind a score. |
| Trading log | Track actual and practice positions separately and review closed trades. |
| Caroni Trading | Follow selected holdings and completed trades the company has shared. |
| Crypto and Learn | Explore simulated crypto charts, market hours and currency conversion. |

**Data and risk.** The beta uses historical equity prices through **20 December 2024**.
The optional TradingView view is separate and may be delayed. Caroni Trading has a financial
interest in the holdings it publishes. The app provides research and education only.
It does not place orders or provide investment advice.

## Run locally

Use Node 24, Python 3.12 and a dedicated development Supabase project.
Follow the [authentication guide](docs/authentication.md) and configure the Supabase URL
and publishable key in `server/.env` before signing in. The demo still uses Supabase
for identity and journal data. It requires no FMP key.

```sh
nvm use 24
npm ci --include=dev --include=optional
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements-dev.txt
[ -f server/.env ] || cp server/.env.example server/.env
```

After configuring the file, run `npm run dev:demo` and open the URL Vite prints.
Stop both servers with Ctrl+C. For local FMP research, configure your own provider key
and run `npm run dev` instead. Keep credentials and private trading records out of Git.

## Check a change

```sh
npm run format:check
npm run lint
npm run lint:python
npm test
npm run build
```

For browser checks, install Chromium with `npx playwright install chromium` and run
`npm run test:browser`. Review both languages and check the guest view separately
from the manager view.

## Developer resources

- [Code map](docs/code-map.md) and [company portfolio prerequisites](docs/code-map.md#company-portfolio)
- [Screening strategy](docs/strategy.md) and [trading log](docs/trading-log.md)
- [Deployment](docs/deployment.md) and [beta approvals](docs/beta-approvals.md)
- [Earlier release notes and dataset attribution](docs/release-archive.md)

The historical sample comes from [Larxel’s S&P 500 Stocks, version 1022](https://www.kaggle.com/datasets/andrewmvd/sp-500-stocks/versions/1022).
The archive preserves the sampling and rounding details.

## Caroni Trading LLC

Miami, Florida, USA · [caroni.financials@gmail.com](mailto:caroni.financials@gmail.com)<br>
[Instagram @caroni_trading](https://www.instagram.com/caroni_trading/) · [X @CaroniTrading](https://x.com/CaroniTrading)
