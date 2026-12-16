# Strategy — initial working specification

Objective: identify companies whose share prices are depressed relative to their
historical price behaviour, while distinguishing potential dislocations from
financial deterioration.

## Initial universe

S&P 500 and Nasdaq-100 constituents, deduplicated. Proposed starting gates:
market cap at least USD 10 billion, institutional ownership above 50%, adequate
liquidity. Thresholds should be confirmed with George and validated on history.

## Metrics

- Price relative to the 52-week high and low (show both).
- Price deviation from daily EMA21: (price / EMA21 - 1) × 100.
- Trailing P/E (only meaningful for positive earnings) relative to sector and history.
- Financial quality: net income, free cash flow, debt, growth and margins.
- Volatility: evaluate ATR as a percentage of price, with risk safeguards.
- Institutional ownership: use disclosed reporting periods and distinguish from
  insider ownership.
- Proposed scores: 30 financial health, 25 discount, 20 valuation, 10 EMA
  deviation, 10 volatility, 5 ownership. Scores measure strategy alignment, not
  likelihood of gains. Missing or stale data must be explicitly identified.

## Exit models for backtesting

- Sell 50% at +5% and remaining 50% at +10% (7.5% gross if both are reached).
- Single original-position exit at +8–10%.
- Risk control, maximum holding duration, fees and slippage to be agreed.
- Test adverse outcomes and compare to an appropriate benchmark; avoid
  survivorship and look-ahead bias. No guarantee of recovery.

## Data

FMP is the initial provider candidate. Verify endpoint access, completeness,
latency, freshness, and licensing before choosing a plan. Provider keys belong
on the server, not in the React bundle. M2 includes a server-side single-ticker connection test. A real request with a personal FMP key is still required to confirm provider access; fixture tests are not live market data.
