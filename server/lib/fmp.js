/**
 * Financial Modeling Prep adapter
 *
 * Validates symbols, requests documented datasets, normalises replies and caches results.
 * Provider restrictions and unavailable fields remain explicit.
 */

const BASE = 'https://financialmodelingprep.com/stable/'
const TIMEOUT_MS = 12_000

export class ProviderError extends Error {
  constructor(status, code, message) {
    super(message)
    this.status = status
    this.code = code
  }
}

export function parseSymbol(value) {
  if (typeof value !== 'string')
    throw new ProviderError(400, 'INVALID_SYMBOL', 'Enter one stock ticker.')
  const symbol = value.trim().toUpperCase()
  if (!/^[A-Z][A-Z0-9.-]{0,14}$/.test(symbol)) {
    throw new ProviderError(
      400,
      'INVALID_SYMBOL',
      'Use a valid ticker such as AAPL, NVDA or BRK-B.',
    )
  }
  return symbol
}

function number(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function positive(value) {
  return number(value) !== null && value > 0 ? value : null
}

function percentFrom(price, reference) {
  return reference !== null ? (price / reference - 1) * 100 : null
}

function isoTimestamp(timestamp) {
  const value = positive(timestamp)
  if (value === null) return null
  const date = new Date(value * 1000)
  return Number.isNaN(date.valueOf()) ? null : date.toISOString()
}

// Normalise provider quote formats while retaining source and availability information.
export function normaliseQuote(raw, symbol, retrievedAt) {
  const record = Array.isArray(raw) ? raw.find((item) => item?.symbol === symbol) : null
  if (!record) throw new ProviderError(404, 'NO_QUOTE', 'No quote was returned for this ticker.')
  const price = positive(record.price)
  if (price === null)
    throw new ProviderError(502, 'INVALID_DATA', 'The provider returned an invalid price.')
  const yearHigh = positive(record.yearHigh)
  const yearLow = positive(record.yearLow)
  const exchange = typeof record.exchange === 'string' ? record.exchange : null
  const currency =
    typeof record.currency === 'string' && /^[A-Z]{3}$/.test(record.currency)
      ? record.currency
      : ['NASDAQ', 'NYSE', 'AMEX', 'NYSEARCA', 'NYSE ARCA', 'NYSE AMERICAN'].includes(
            exchange?.toUpperCase(),
          )
        ? 'USD'
        : null
  return {
    source: 'Financial Modeling Prep',
    dataType: 'quote',
    symbol,
    name: typeof record.name === 'string' ? record.name : symbol,
    exchange,
    currency,
    price,
    changePct: number(record.changePercentage),
    volume: positive(record.volume),
    marketCap: positive(record.marketCap),
    yearHigh,
    yearLow,
    fromHighPct: percentFrom(price, yearHigh),
    fromLowPct: percentFrom(price, yearLow),
    marketTimestamp: isoTimestamp(record.timestamp),
    marketDate: null,
    retrievedAt,
  }
}

function normaliseEod(raw, symbol, retrievedAt) {
  const records = Array.isArray(raw) ? raw : []
  const valid = records
    .filter(
      (record) =>
        record?.symbol === symbol &&
        /^\d{4}-\d{2}-\d{2}$/.test(record?.date) &&
        positive(record.price) !== null,
    )
    .sort((a, b) => b.date.localeCompare(a.date))
  const latest = valid[0]
  if (!latest)
    throw new ProviderError(404, 'NO_QUOTE', 'No end-of-day price was returned for this ticker.')
  const previous = valid.find((item) => item.date < latest.date)
  return {
    source: 'Financial Modeling Prep',
    dataType: 'end-of-day',
    symbol,
    name: symbol,
    exchange: null,
    currency: null,
    price: latest.price,
    changePct: previous ? percentFrom(latest.price, previous.price) : null,
    volume: positive(latest.volume),
    marketCap: null,
    yearHigh: null,
    yearLow: null,
    fromHighPct: null,
    fromLowPct: null,
    marketTimestamp: null,
    marketDate: latest.date,
    retrievedAt,
  }
}

// Extract sorted, deduplicated historical closing-price observations.
export function normalisePriceHistory(raw, symbol) {
  const dates = new Map()
  for (const row of Array.isArray(raw) ? raw : []) {
    if (
      row?.symbol !== symbol ||
      !/^\d{4}-\d{2}-\d{2}$/.test(row.date) ||
      positive(row.price) === null
    )
      continue
    const timestamp = Date.parse(row.date + 'T00:00:00Z')
    if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== row.date)
      continue
    dates.set(row.date, { date: row.date, price: row.price })
  }
  const points = [...dates.values()].sort((a, b) => a.date.localeCompare(b.date))
  if (points.length < 2)
    throw new ProviderError(
      404,
      'NO_HISTORY',
      'Fewer than two historical closing prices were available.',
    )
  return points
}

export function createFmpClient({
  apiKey = '',
  fetchImpl = globalThis.fetch,
  now = Date.now,
  ttlMs = 60_000,
  maxEntries = 100,
  takeRequest = () => {},
} = {}) {
  const key = apiKey.trim()
  const cache = new Map()
  const inFlight = new Map()
  const historyCache = new Map()
  const historyPending = new Map()

  // Central request boundary: enforce the local budget, timeout and sanitised provider errors.
  async function get(endpoint, symbol, parameters = {}) {
    // The URL and key stay exclusively on this server. Never log the full URL.
    const url = new URL(endpoint, BASE)
    url.searchParams.set('symbol', symbol)
    url.searchParams.set('apikey', key)
    for (const [name, value] of Object.entries(parameters)) {
      if (name !== 'days') url.searchParams.set(name, String(value))
    }
    if (endpoint.startsWith('historical-price-eod/')) {
      const current = new Date(now())
      const prior = new Date(now() - (parameters.days || 14) * 24 * 60 * 60 * 1000)
      url.searchParams.set('from', prior.toISOString().slice(0, 10))
      url.searchParams.set('to', current.toISOString().slice(0, 10))
    }
    takeRequest()
    let response
    try {
      response = await fetchImpl(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
        redirect: 'error',
      })
    } catch (error) {
      if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
        throw new ProviderError(
          504,
          'PROVIDER_TIMEOUT',
          'Market data request timed out. Try again.',
        )
      }
      throw new ProviderError(
        502,
        'PROVIDER_UNREACHABLE',
        'Unable to reach the market data provider.',
      )
    }
    if (response.status === 401)
      throw new ProviderError(
        401,
        'INVALID_API_KEY',
        'FMP rejected your API key. Check server/.env.',
      )
    if (response.status === 403 || response.status === 402)
      throw new ProviderError(
        403,
        'ENDPOINT_RESTRICTED',
        'Your FMP plan does not permit this endpoint.',
      )
    if (response.status === 429)
      throw new ProviderError(429, 'RATE_LIMITED', 'FMP request limit reached. Try again later.')
    if (!response.ok)
      throw new ProviderError(502, 'PROVIDER_ERROR', 'The market data provider returned an error.')
    let data
    try {
      data = await response.json()
    } catch {
      throw new ProviderError(502, 'INVALID_DATA', 'The provider returned an unreadable response.')
    }
    if (!Array.isArray(data)) {
      // Do not return or log upstream error text: it can contain credentials.
      throw new ProviderError(
        502,
        'INVALID_DATA',
        'The provider did not return the expected stock data.',
      )
    }
    return data
  }

  // Fetch a quote; the restricted-endpoint fallback is explicitly marked end-of-day.
  async function load(symbol, allowFallback = true) {
    let data, quote
    try {
      data = await get('quote', symbol)
      quote = normaliseQuote(data, symbol, new Date(now()).toISOString())
    } catch (error) {
      if (!allowFallback || error.code !== 'ENDPOINT_RESTRICTED') throw error
      // Personal/basic plans may expose historical prices rather than intraday quotes.
      // Keep the result explicitly marked end-of-day and do not invent missing fields.
      data = await get('historical-price-eod/light', symbol)
      quote = normaliseEod(data, symbol, new Date(now()).toISOString())
    }
    cache.set(symbol, { quote, expires: now() + ttlMs })
    if (cache.size > maxEntries) cache.delete(cache.keys().next().value)
    return quote
  }

  async function loadHistory(symbol) {
    // Ask for 20 years first; if the plan restricts that range, request five.
    // Always report actual returned dates, never claim that a range is all-time.
    let points,
      requestedYears = 20
    try {
      points = normalisePriceHistory(
        await get('historical-price-eod/light', symbol, { days: 7305 }),
        symbol,
      )
    } catch (error) {
      if (
        !['ENDPOINT_RESTRICTED', 'NO_HISTORY', 'PROVIDER_ERROR', 'INVALID_DATA'].includes(
          error.code,
        )
      )
        throw error
      requestedYears = 5
      points = normalisePriceHistory(
        await get('historical-price-eod/light', symbol, { days: 1827 }),
        symbol,
      )
    }
    const result = {
      symbol,
      requestedYears,
      points,
      from: points[0].date,
      to: points.at(-1).date,
      retrievedAt: new Date(now()).toISOString(),
      source: 'Financial Modeling Prep',
    }
    historyCache.set(symbol, { result, expires: now() + 6 * 60 * 60_000 })
    if (historyCache.size > maxEntries) historyCache.delete(historyCache.keys().next().value)
    return result
  }

  return {
    configured: Boolean(key),
    async priceHistory(input) {
      const symbol = parseSymbol(input)
      if (!key)
        throw new ProviderError(
          503,
          'NOT_CONFIGURED',
          'Add your FMP API key to server/.env and restart BUY.',
        )
      const stored = historyCache.get(symbol)
      if (stored?.expires > now()) return stored.result
      if (historyPending.has(symbol)) return historyPending.get(symbol)
      const pending = loadHistory(symbol)
      historyPending.set(symbol, pending)
      try {
        return await pending
      } finally {
        historyPending.delete(symbol)
      }
    },
    async scanQuote(input) {
      const symbol = parseSymbol(input)
      if (!key)
        throw new ProviderError(
          503,
          'NOT_CONFIGURED',
          'Add your FMP API key to server/.env and restart BUY.',
        )
      const stored = cache.get(symbol)
      if (stored?.expires > now() && stored.quote.dataType === 'quote') return stored.quote
      // An EOD-only fallback lacks required market cap and 52-week range.
      return load(symbol, false)
    },
    // Collect the individual financial datasets; retain partial coverage when permitted.
    async research(input) {
      const symbol = parseSymbol(input)
      if (!key)
        throw new ProviderError(
          503,
          'NOT_CONFIGURED',
          'Add your FMP API key to server/.env and restart BUY.',
        )
      const annual = { period: 'annual', limit: 5 }
      const datasets = [
        ['profile', 'profile', {}],
        ['ratiosTtm', 'ratios-ttm', {}],
        ['ratiosAnnual', 'ratios', annual],
        ['history', 'historical-price-eod/full', { days: 370 }],
        ['income', 'income-statement', annual],
        ['balance', 'balance-sheet-statement', annual],
        ['cashFlow', 'cash-flow-statement', annual],
      ]
      const data = {}
      const issues = []
      for (const [name, endpoint, parameters] of datasets) {
        try {
          data[name] = await get(endpoint, symbol, parameters)
        } catch (error) {
          if (
            !(error instanceof ProviderError) ||
            [
              'INVALID_API_KEY',
              'RATE_LIMITED',
              'PROVIDER_UNREACHABLE',
              'PROVIDER_TIMEOUT',
              'LOCAL_BUDGET',
            ].includes(error.code)
          )
            throw error
          data[name] = []
          issues.push({ dataset: name, code: error.code })
        }
      }
      return { data, issues }
    },
    async quote(input) {
      const symbol = parseSymbol(input)
      if (!key)
        throw new ProviderError(
          503,
          'NOT_CONFIGURED',
          'Add your FMP API key to server/.env and restart BUY.',
        )
      const stored = cache.get(symbol)
      if (stored?.expires > now()) return { ...stored.quote, cached: true }
      if (inFlight.has(symbol)) return { ...(await inFlight.get(symbol)), cached: true }
      const pending = load(symbol)
      inFlight.set(symbol, pending)
      try {
        return { ...(await pending), cached: false }
      } finally {
        inFlight.delete(symbol)
      }
    },
  }
}
