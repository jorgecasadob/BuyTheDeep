/**
 * Company analysis engine
 *
 * Normalises fiscal-year and price records, calculates EMA/ATR and financial ratios, and
 * evaluates the provisional strategy gates and score. Unknown values stay unknown.
 */

import { strategy } from '../../src/config/strategy.js'

const finite = (value) => typeof value === 'number' && Number.isFinite(value)
const num = (value) => (finite(value) ? value : null)
const positive = (value) => (finite(value) && value > 0 ? value : null)
const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value))
const round = (value) => Math.round(value * 100) / 100
const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b)
  const half = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2
}

// Technical indicators calculated from chronological price observations.
export function ema(values, length = 21) {
  if (!Number.isInteger(length) || length < 1 || values.length < length || !values.every(finite))
    return null
  let value = values.slice(0, length).reduce((a, b) => a + b, 0) / length
  const factor = 2 / (length + 1)
  for (const close of values.slice(length)) value += factor * (close - value)
  return value
}

export function atr(rows, length = 14) {
  if (!Number.isInteger(length) || length < 1 || rows.length < length + 1) return null
  const trueRanges = []
  for (let i = 1; i < rows.length; i++) {
    const { high, low } = rows[i]
    const prev = rows[i - 1].close
    if (![high, low, prev].every(finite) || high < low) return null
    trueRanges.push(Math.max(high - low, Math.abs(high - prev), Math.abs(low - prev)))
  }
  let value = trueRanges.slice(0, length).reduce((a, b) => a + b, 0) / length
  for (const range of trueRanges.slice(length)) value = (value * (length - 1) + range) / length
  return value
}

// Normalise and deduplicate provider records for the requested symbol and reporting period.
function records(rows, symbol) {
  return Array.isArray(rows) ? rows.filter((row) => row?.symbol === symbol) : []
}
function yearly(rows, symbol) {
  const years = new Map()
  for (const row of records(rows, symbol)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date) || (row.period && row.period !== 'FY')) continue
    const year = String(row.fiscalYear || row.date.slice(0, 4))
    if (!/^\d{4}$/.test(year)) continue
    if (!years.has(year) || row.date > years.get(year).date) years.set(year, row)
  }
  return years
}
function daily(rows, symbol) {
  const dates = new Map()
  for (const row of records(rows, symbol)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date) || positive(row.close) == null) continue
    dates.set(row.date, {
      date: row.date,
      close: row.close,
      high: num(row.high),
      low: num(row.low),
      volume: num(row.volume),
    })
  }
  return [...dates.values()].sort((a, b) => a.date.localeCompare(b.date))
}
function text(value) {
  return typeof value === 'string' && value.trim() ? value : null
}
function scorePart(label, max, points, note) {
  return { label, max, points: points == null ? null : round(clamp(points, 0, max)), note }
}
function gate(label, state, detail) {
  return { label, state, detail }
}

export function analyseResearch({ quote, data, issues = [], now = Date.now }) {
  const symbol = quote.symbol
  const profile = records(data.profile, symbol)[0] || {}
  const ttm = records(data.ratiosTtm, symbol)[0] || {}
  const annualRatios = yearly(data.ratiosAnnual, symbol)
  const income = yearly(data.income, symbol)
  const balance = yearly(data.balance, symbol)
  const cashFlow = yearly(data.cashFlow, symbol)
  const years = [...new Set([...income.keys(), ...balance.keys(), ...cashFlow.keys()])]
    .sort()
    .reverse()
    .slice(0, 5)
  // Join income, balance sheet and cash flow by fiscal year, without filling from other years.
  const financials = years.map((year) => {
    const inc = income.get(year) || {},
      bal = balance.get(year) || {},
      cf = cashFlow.get(year) || {}
    const unit = (row) => {
      const code =
        typeof row.reportedCurrency === 'string' ? row.reportedCurrency.trim().toUpperCase() : ''
      return /^[A-Z]{3}$/.test(code) ? code : null
    }
    const units = new Set([inc, bal, cf].filter((row) => Object.keys(row).length).map(unit))
    return {
      year,
      date: inc.date || bal.date || cf.date || null,
      currency: units.size === 1 ? [...units][0] : null,
      incomeCurrency: unit(inc),
      balanceCurrency: unit(bal),
      cashFlowCurrency: unit(cf),
      revenue: num(inc.revenue),
      netIncome: num(inc.netIncome),
      ebitda: num(inc.ebitda),
      eps: num(inc.eps),
      assets: num(bal.totalAssets),
      liabilities: num(bal.totalLiabilities),
      debt: num(bal.totalDebt),
      cash: num(bal.cashAndCashEquivalents),
      freeCashFlow: num(cf.freeCashFlow),
      operatingCashFlow: num(cf.operatingCashFlow),
    }
  })
  // Evaluate the latest reported fiscal year, without filling from mismatched years.
  const latest = financials[0] || {}
  const previous = financials[1] || {}
  const sector = text(profile.sector)
  const financialSector = sector != null && /financial|real estate/i.test(sector)
  // Derive technical and financial metrics from available data.
  const rows = daily(data.history, symbol)
  const last = rows.at(-1)
  const ema21 = ema(
    rows.map((row) => row.close),
    strategy.emaDays,
  )
  const emaOffset = ema21 != null && ema21 > 0 ? (quote.price / ema21 - 1) * 100 : null
  const atr14 = atr(rows)
  const atrPct = atr14 != null && last?.close > 0 ? (atr14 / last.close) * 100 : null
  const pe = num(ttm.priceToEarningsRatioTTM)
  const peHistory = [...annualRatios.values()]
    .map((row) => positive(row.priceToEarningsRatio))
    .filter((value) => value != null)
  const medianPe = peHistory.length >= 3 ? median(peHistory) : null
  const rangeValid =
    positive(quote.yearHigh) != null &&
    positive(quote.yearLow) != null &&
    quote.yearHigh > quote.yearLow
  const drawdown = rangeValid ? Math.max(0, (1 - quote.price / quote.yearHigh) * 100) : null
  const rangePosition = rangeValid
    ? clamp((quote.price - quote.yearLow) / (quote.yearHigh - quote.yearLow)) * 100
    : null
  const marketCap =
    positive(quote.marketCap) ?? (profile.currency === 'USD' ? positive(profile.marketCap) : null)
  const revenueGrowth =
    Number(latest.year) === Number(previous.year) + 1 &&
    latest.incomeCurrency &&
    latest.incomeCurrency === previous.incomeCurrency &&
    positive(previous.revenue) != null &&
    finite(latest.revenue)
      ? (latest.revenue / previous.revenue - 1) * 100
      : null
  const debtRatio =
    !financialSector &&
    sector != null &&
    latest.incomeCurrency &&
    latest.incomeCurrency === latest.balanceCurrency &&
    positive(latest.ebitda) != null &&
    num(latest.debt) != null &&
    num(latest.cash) != null
      ? (latest.debt - latest.cash) / latest.ebitda
      : null
  const sharesOwned = null // The current account does not expose this endpoint. Never impute ownership.

  // Provisional, auditable alignment points; this is not a forecast or probability.
  const healthNet = latest.netIncome == null ? null : latest.netIncome > 0 ? 10 : 0
  const healthFcf =
    latest.freeCashFlow == null || financialSector || sector == null
      ? null
      : latest.freeCashFlow > 0
        ? 10
        : 0
  const healthDebt = debtRatio == null ? null : 10 * clamp((4 - debtRatio) / 2.5)
  const parts = [
    scorePart('Profitability', 10, healthNet, 'Latest annual net income is positive.'),
    scorePart(
      'Free cash flow',
      10,
      healthFcf,
      'Positive annual FCF; financial and real-estate sectors need separate analysis.',
    ),
    scorePart(
      'Debt sustainability',
      10,
      healthDebt,
      'Net debt / annual EBITDA: full points at ≤1.5×; zero at ≥4×.',
    ),
    scorePart(
      '52-week drawdown',
      15,
      drawdown == null ? null : 15 * clamp((drawdown - 10) / 25),
      '10% to 35% drawdown from high.',
    ),
    scorePart(
      '52-week low proximity',
      10,
      rangePosition == null ? null : 10 * clamp((60 - rangePosition) / 45),
      'Full points within bottom 15% of range; zero above 60%.',
    ),
    scorePart(
      'Valuation',
      20,
      pe == null
        ? null
        : pe <= 0
          ? 0
          : medianPe == null
            ? null
            : 20 * clamp((1.25 - pe / medianPe) / 0.65),
      'Trailing P/E compared with median of at least three positive annual P/E readings.',
    ),
    scorePart(
      'EMA 21 deviation',
      10,
      emaOffset == null ? null : 10 * clamp(-emaOffset / 12),
      'Price below daily EMA 21; full points at 12% below.',
    ),
    scorePart(
      'Volatility',
      10,
      atrPct == null
        ? null
        : 10 * (atrPct < 2 ? clamp(atrPct / 2) : atrPct <= 5 ? 1 : clamp((10 - atrPct) / 5)),
      'ATR14 / last daily close; target band 2–5%. Excess volatility is penalised.',
    ),
    scorePart(
      'Institutional ownership',
      5,
      null,
      'Required ownership data unavailable on current plan.',
    ),
  ]
  const available = parts.filter((part) => part.points != null)
  const availablePoints = available.reduce((sum, part) => sum + part.max, 0)
  const earnedPoints = round(available.reduce((sum, part) => sum + part.points, 0))
  // Mandatory checks are independent of score: a missing gate is not a pass.
  const gates = [
    gate(
      'Market cap ≥ $10B',
      marketCap == null || (quote.currency !== 'USD' && profile.currency !== 'USD')
        ? 'unknown'
        : marketCap >= strategy.minMarketCapUsd
          ? 'pass'
          : 'fail',
      'Initial large-cap requirement.',
    ),
    gate(
      'Institutional ownership > 50%',
      sharesOwned == null
        ? 'unknown'
        : sharesOwned > strategy.minInstitutionalOwnershipPct
          ? 'pass'
          : 'fail',
      'Mandatory; owner percentage is not available.',
    ),
    gate(
      'Positive trailing P/E',
      pe == null ? 'unknown' : pe > 0 ? 'pass' : 'fail',
      'Negative earnings do not meet the profitability rule.',
    ),
    gate(
      'Latest fiscal-year profit',
      latest.netIncome == null ? 'unknown' : latest.netIncome > 0 ? 'pass' : 'fail',
      'Annual net income must be positive.',
    ),
    gate(
      'Latest fiscal-year FCF',
      latest.freeCashFlow == null || financialSector || sector == null
        ? 'unknown'
        : latest.freeCashFlow > 0
          ? 'pass'
          : 'fail',
      'Positive FCF for non-financial companies; specialised sectors require a different model.',
    ),
  ]
  const state = gates.some((item) => item.state === 'fail')
    ? 'fails-gates'
    : gates.some((item) => item.state === 'unknown') || availablePoints < 100
      ? 'incomplete'
      : 'passes-gates'
  return {
    quote,
    profile: {
      name: text(profile.companyName) || quote.name,
      sector,
      industry: text(profile.industry),
      description: text(profile.description),
      beta: num(profile.beta),
      currency: text(profile.currency) || quote.currency,
    },
    metrics: {
      marketCap,
      pe,
      medianPe,
      peHistoryCount: peHistory.length,
      revenueGrowth,
      debtRatio,
      ema21,
      emaOffset,
      atr14,
      atrPct,
      drawdown,
      rangePosition,
      sharesOwned,
      historyCount: rows.length,
      lastDailyDate: last?.date || null,
    },
    financials,
    financialCurrency: latest.currency || null,
    history: rows.map((row) => ({ date: row.date, close: row.close })),
    score: { parts, earnedPoints, availablePoints, maxPoints: 100, state, gates },
    issues,
    analysedAt: new Date(now()).toISOString(),
  }
}
