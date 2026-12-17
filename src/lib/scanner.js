/**
 * Shared scanning pipeline
 *
 * Validates the universe, filters quotes by price and size, requests detailed analysis within
 * limits, and ranks candidates without treating missing data as a passed check.
 */

export const MAX_WATCHLIST = 20
export const MAX_ANALYSES = 4
export const STARTER_WATCHLIST = [
  'NVDA',
  'AMD',
  'INTC',
  'AAPL',
  'MSFT',
  'GOOGL',
  'AMZN',
  'META',
  'AVGO',
  'QCOM',
  'ORCL',
  'CRM',
]

export function parseWatchlist(input, maxSymbols = MAX_WATCHLIST) {
  const tokens = String(input)
    .trim()
    .toUpperCase()
    .split(/[\s,;]+/)
    .filter(Boolean)
  const symbols = [...new Set(tokens)]
  if (!symbols.length) throw new Error('Enter at least one stock ticker.')
  if (symbols.length > maxSymbols)
    throw new Error(`Use at most ${maxSymbols} unique tickers per scan.`)
  if (symbols.some((t) => !/^[A-Z][A-Z0-9.-]{0,14}$/.test(t))) {
    throw new Error('Use valid stock tickers separated by commas or spaces.')
  }
  return symbols
}

const finite = (n) => typeof n === 'number' && Number.isFinite(n)

// First-pass eligibility filter: require usable USD quote, size and discount.
export function initialScreen(quote, { minMarketCap, minDiscount }) {
  if (
    quote.currency !== 'USD' ||
    !finite(quote.marketCap) ||
    quote.marketCap <= 0 ||
    !finite(quote.price) ||
    quote.price <= 0 ||
    !finite(quote.yearHigh) ||
    quote.yearHigh <= 0
  ) {
    const missing = []
    if (quote.currency !== 'USD') missing.push('USD currency not established')
    if (!finite(quote.marketCap) || quote.marketCap <= 0) missing.push('market cap')
    if (!finite(quote.price) || quote.price <= 0) missing.push('price')
    if (!finite(quote.yearHigh) || quote.yearHigh <= 0) missing.push('52-week high')
    return {
      status: 'unavailable',
      reason: 'Quote unavailable: ' + missing.join(', '),
      discount: null,
    }
  }
  const discount = (1 - quote.price / quote.yearHigh) * 100
  if (quote.marketCap < minMarketCap)
    return { status: 'filtered', reason: 'Below market-cap threshold', discount }
  if (discount + 1e-8 < minDiscount)
    return { status: 'filtered', reason: 'Below discount threshold', discount }
  return { status: 'shortlisted', reason: 'Initial price and size filters passed', discount }
}

// Rank complete and provisional assessments before failed or unassessed candidates.
export function sortedResults(rows) {
  function priority(row) {
    if (row.analysis?.score?.state === 'passes-gates') return -1
    if (row.analysis?.score?.state === 'incomplete') return 0
    if (row.analysis) return 1
    if (row.status === 'shortlisted') return 2
    if (row.status === 'filtered') return 3
    return 4
  }
  return [...rows].sort(
    (a, b) =>
      priority(a) - priority(b) ||
      (b.analysis?.score?.earnedPoints ?? -1) - (a.analysis?.score?.earnedPoints ?? -1) ||
      (b.discount ?? -Infinity) - (a.discount ?? -Infinity) ||
      a.symbol.localeCompare(b.symbol),
  )
}

class ScanRequestError extends Error {
  constructor(code, message) {
    super(message)
    this.code = code
  }
}

export async function requestMarket(endpoint, symbol, signal) {
  const { apiFetch } = await import('./auth-client.js')
  const res = await apiFetch(`/api/${endpoint}?symbol=${encodeURIComponent(symbol)}`, { signal })
  let result
  try {
    result = await res.json()
  } catch {
    throw new ScanRequestError(
      'INVALID_RESPONSE',
      'Invalid server response. Is Buy the Deep running?',
    )
  }
  if (!res.ok)
    throw new ScanRequestError(
      result.code || 'REQUEST_FAILED',
      result.message || 'Market data request failed.',
    )
  if (endpoint === 'quote' && (result.symbol !== symbol || !finite(result.price)))
    throw new ScanRequestError('INVALID_RESPONSE', 'The quote response was incomplete.')
  if (endpoint === 'analyse' && (result.quote?.symbol !== symbol || !result.score))
    throw new ScanRequestError('INVALID_RESPONSE', 'The company analysis response was incomplete.')
  return result
}

const blocking = new Set([
  'INVALID_API_KEY',
  'RATE_LIMITED',
  'NOT_CONFIGURED',
  'PROVIDER_UNREACHABLE',
  'PROVIDER_TIMEOUT',
  'INVALID_RESPONSE',
  'REQUEST_FAILED',
  'LOCAL_BUDGET',
  'INTERNAL_ERROR',
])

// Run the bounded two-stage quote and detailed-research pipeline.
export async function scanWatchlist({
  symbols,
  minMarketCap,
  minDiscount,
  maxAnalyses,
  request = requestMarket,
  signal,
  onProgress = () => {},
  maxSymbols = MAX_WATCHLIST,
  maxDetailed = MAX_ANALYSES,
}) {
  // Always validate even if called outside React. These limits prevent accidental bulk requests.
  const tickers = parseWatchlist(symbols.join(','), maxSymbols)
  if (
    !finite(minMarketCap) ||
    minMarketCap < 0 ||
    !finite(minDiscount) ||
    minDiscount < 0 ||
    minDiscount > 100 ||
    !Number.isInteger(maxAnalyses) ||
    maxAnalyses < 1 ||
    maxAnalyses > maxDetailed
  ) {
    throw new Error('Invalid scanner settings.')
  }
  const rows = tickers.map((symbol) => ({
    symbol,
    status: 'pending',
    reason: 'Waiting for initial quote',
    quote: null,
    discount: null,
    analysis: null,
  }))
  let completedQuotes = 0,
    completedAnalyses = 0,
    plannedAnalyses = 0
  let stage = 'quotes',
    stopReason = ''
  const notify = () =>
    onProgress({
      stage,
      completedQuotes,
      completedAnalyses,
      plannedAnalyses,
      stopReason,
      rows: rows.map((row) => ({ ...row })),
    })
  function checkError(error) {
    if (signal?.aborted || error?.name === 'AbortError') return 'Scan stopped by user.'
    if (blocking.has(error?.code) || error?.name === 'TypeError')
      return error.message || 'Market data connection interrupted.'
    return ''
  }
  notify()
  // Stage 1: retrieve quotes and evaluate price/size before spending detailed-analysis calls.
  for (const row of rows) {
    if (signal?.aborted) {
      stopReason = 'Scan stopped by user.'
      break
    }
    try {
      const quote = await request('quote', row.symbol, signal)
      row.quote = quote
      Object.assign(row, initialScreen(quote, { minMarketCap, minDiscount }))
      completedQuotes++
    } catch (error) {
      stopReason = checkError(error)
      row.status = stopReason ? 'pending' : 'error'
      row.reason = error.message || 'Quote unavailable.'
      if (!stopReason) completedQuotes++
    }
    notify()
    if (stopReason) break
  }
  // Stage 2: assess only the largest qualified drawdowns within the requested limit.
  if (!stopReason && !signal?.aborted) {
    const candidates = rows
      .filter((row) => row.status === 'shortlisted')
      .sort((a, b) => b.discount - a.discount || a.symbol.localeCompare(b.symbol))
    const toAnalyse = candidates.slice(0, maxAnalyses)
    plannedAnalyses = toAnalyse.length
    stage = 'analysis'
    notify()
    for (const row of toAnalyse) {
      if (signal?.aborted) {
        stopReason = 'Scan stopped by user.'
        break
      }
      try {
        const analysis = await request('analyse', row.symbol, signal)
        row.analysis = analysis
        row.status = 'analysed'
        row.reason =
          analysis.score.state === 'fails-gates'
            ? 'Fails one or more strategy gates'
            : 'Provisional assessment; full qualification pending'
        completedAnalyses++
      } catch (error) {
        stopReason = checkError(error)
        row.reason = error.message || 'Detailed analysis unavailable.'
        if (!stopReason) {
          row.status = 'analysis-error'
          completedAnalyses++
        }
      }
      notify()
      if (stopReason) break
    }
    for (const row of candidates.slice(maxAnalyses))
      row.reason = 'Price candidate; detailed analysis deferred to conserve quota'
  }
  if (!stopReason && signal?.aborted) stopReason = 'Scan stopped by user.'
  stage = stopReason ? 'stopped' : 'complete'
  notify()
  return {
    stage,
    completedQuotes,
    completedAnalyses,
    plannedAnalyses,
    stopReason,
    rows: sortedResults(rows),
  }
}
