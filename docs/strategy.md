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

## M3.2 — provisional single-company analysis implementation

Coverage test on George's existing FMP account (16 Dec 2026): stock quote,
profile, trailing and annual ratios, full and light daily prices, and annual
income/balance/cash-flow statements passed. Institutional ownership, S&P 500
constituents, Nasdaq constituents, and batch quotes returned HTTP 402.
The app does not manufacture these missing datasets or silently substitute
institutional ownership with another metric.

The current implementation calculates auditable alignment points, not a buy
instruction. A partial score displays points earned out of points that could
actually be assessed. No confirmed match is allowed while any mandatory gate
is unknown or failed.

| Component | Points | Provisional calculation |
|---|---:|---|
| Profitability | 10 | positive latest annual net income |
| Free cash flow | 10 | positive annual FCF |
| Debt sustainability | 10 | net debt / EBITDA; full at ≤1.5×, zero at ≥4× |
| 52-week drawdown | 15 | linear from 10% to 35% drawdown |
| 52-week low proximity | 10 | full within bottom 15% of range, zero above 60% |
| Valuation | 20 | trailing positive P/E versus own median of at least three positive annual P/E readings; full at ≤0.6× median, zero at ≥1.25× |
| EMA 21 | 10 | linear from price at EMA to 12% below |
| Volatility | 10 | daily Wilder ATR14 / last close; 2–5% target, reduced points outside |
| Institutional ownership | 5 | unavailable; not assessed |

Hard gates: market cap ≥ USD 10B; institutional ownership strictly >50%;
positive trailing P/E and most recent annual net income; positive free cash flow
for non-financial sectors. FCF/debt criteria for financial and real-estate
sectors cannot be evaluated with this model. This implementation uses a
company's own historical valuation, not sector peers. This is a deliberately
provisional specification that requires user confirmation, sector calibration,
data recency controls and rigorous backtesting. Higher volatility does not
imply faster recovery. The result is not a classification of business solvency.

Each company analysis retrieves up to eight API datasets; successful reports
are cached on the local server for 15 minutes. No automatic market-wide scan
is implemented. In a subsequent milestone, official or licensed constituents
and institutional-ownership data must be sourced and query budgets designed.


### M3.2 presentation adjustment

Until institutional ownership data is available, the company page hides its
unpopulated metric, points row and gate. A single compact footer discloses the
missing requirement. The underlying score and mandatory gate are unchanged:
available points remain at most 95/100 and no confirmed qualifying match can
be generated. When a real ownership percentage becomes available, the metric
and checks should appear again.


## M3.3 — limited automated watchlist scanner (historical; superseded in v0.5.0)

The default development watchlist contains 12 example US equities, is editable,
and is saved locally in the browser. The scanner accepts up to 20 distinct
tickers and explicitly does not claim to scan the entire S&P 500/Nasdaq-100.
The initial prefilter checks a USD market cap of at least $10B and a drawdown
of at least 15% from the provider-reported 52-week high. Both prefilters are
adjustable. Price/size filters run first, then up to four (default three) of
the largest discounted shortlisted stocks undergo detailed company analysis.
Only the researched stocks receive provisional alignment points. The
remaining shortlisted stocks are clearly labelled as deferred. Missing quote
data or currency is not treated as passing.

Results can be inspected with full company reports. The scanner performs
sequential requests, stops when API quota/authentication/network errors occur,
and offers a cancellation control that prevents starting further requests.
An already-started server request may still complete. At most 20 quote calls
plus four detailed reports (up to eight calls per report, before cache hits)
are needed for one maximum-size scan; this is a per-scan bound, not a daily
provider quota guarantee. Avoid repeated scans that would exhaust the plan.

The threshold values, watchlist, and provisional scoring remain development
defaults. Institution ownership is still unavailable and no full qualification
is inferred. No trade instructions, automation or broker connectivity are
implemented.


### Financial comparison presentation

The AAPL data-access diagnostic confirmed five distinct annual filings
(2026, 2025, 2024, 2023, 2022) on all three statement endpoints. The report
explicitly lists available years. At desktop widths the comparison table
shows every returned year; on narrow screens it displays all fiscal years
as stacked sections so earlier years do not disappear into horizontal
scrolling. A warning is shown when fewer than three fiscal years are supplied.

## v0.5.0 curated market scan

For the personal research prototype, the initial universe is 70 hand-selected US-listed companies, not the full S&P 500/Nasdaq-100 or the provider's exact entitlement list. The scanner checks each full quote once, selects $10B+ stocks at least 15% below the 52-week high, and analyses up to 20 starting with the largest drawdowns. Top 10/20 displays rank assessed, non-failing candidates by earned available points; a price candidate that was not fully assessed is not ranked as such. Show coverage, missing data and actual timestamps. Institutional ownership remains unverified. Long-range price charts request up to 20 years and label the actual range returned (Basic is documented at five years). No returns or recovery speed are guaranteed.

## User guide (v0.8.6)

The intended workflow is unleveraged, long-only swing research in actual shares
(paid in full), not CFD, margin or leveraged trading. A holding period may be
days, weeks or months; longer holdings remain possible. Exit targets are set
independently by the user, and losing or flat outcomes are recorded as well as
wins. None of the illustrative returns in the guide represents a prediction or
a validated strategy target. The original proposed screening and backtesting
rules above have not changed. The app does not execute broker orders.

The user-facing guide explains the implemented curated universe and the $10B /
15% initial price screen, the provisional score and missing institutional data,
and the manual log workflow. It expressly differentiates actual shares from
CFDs, and includes a link to the CNMV investor explanation of CFD risks.
