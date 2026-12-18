/**
 * Trading journal calculations
 *
 * Validates dates and reported returns, computes holding periods and unweighted outcome
 * statistics, and builds chart scales without assuming invested amounts.
 */

const tickerPattern = /^[A-Z][A-Z0-9.-]{0,14}$/
const demoPattern = /^DEMO[0-9]{2}$/

// The browser's local calendar date, not UTC midnight.
export function localDate(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}
export function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '1900-01-01')
    return false
  const time = Date.parse(value + 'T00:00:00Z')
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value
}
export function daysBetween(opened, closed) {
  if (!validDate(opened) || !validDate(closed) || closed < opened) return null
  return Math.round((Date.parse(closed) - Date.parse(opened)) / 86_400_000)
}
// Validate individual journal entries before sending them to storage.
export function validateOpening(
  { symbol, openedOn, practice, shareOutcome = false, origin = 'manual' },
  today = localDate(),
) {
  const clean = String(symbol ?? '')
    .trim()
    .toUpperCase()
  if (!tickerPattern.test(clean))
    throw new Error('Enter a single valid stock symbol, such as NVDA.')
  if (!validDate(openedOn) || openedOn > today)
    throw new Error('Enter an opening date today or earlier.')
  if (typeof practice !== 'boolean') throw new Error('Choose an actual or practice position.')
  if (!practice && demoPattern.test(clean))
    throw new Error('Fictional demo symbols can only be recorded as practice.')
  if (!['manual', 'scanner', 'research'].includes(origin)) throw new Error('Invalid entry source.')
  return {
    symbol: clean,
    opened_on: openedOn,
    practice,
    origin,
    share_outcome: !practice && shareOutcome === true,
  }
}
export function validateClosing(
  { openedOn, closedOn, returnPct },
  today = localDate(),
  locale = 'en-US',
) {
  if (!validDate(openedOn) || !validDate(closedOn) || closedOn < openedOn || closedOn > today) {
    throw new Error('The closing date must be on or after opening, and no later than today.')
  }
  // Spanish input accepts a decimal comma as well as a point. Grouping is not supported.
  const input = String(returnPct ?? '')
    .trim()
    .replace('−', '-')
  const raw = locale.startsWith('es') ? input.replace(',', '.') : input
  if (!/^[+-]?(?:\d+(?:\.\d{1,4})?|\.\d{1,4})$/.test(raw))
    throw new Error('Enter a signed percentage, for example 8, 0 or -5.25.')
  const value = Number(raw)
  if (!Number.isFinite(value) || value < -100 || value > 100000)
    throw new Error('For a long stock position, enter a return between -100% and 100,000%.')
  return { closed_on: closedOn, return_pct: value }
}
// Summarise open/closed and positive/negative/flat records without weighting by amount.
export function summarizeTrades(rows) {
  const closed = rows.filter(
    (row) =>
      row.closed_on != null && row.return_pct != null && Number.isFinite(Number(row.return_pct)),
  )
  const values = closed.map((row) => Number(row.return_pct))
  return {
    open: rows.filter((row) => row.closed_on == null).length,
    closed: closed.length,
    positive: values.filter((n) => n > 0).length,
    negative: values.filter((n) => n < 0).length,
    flat: values.filter((n) => n === 0).length,
    average: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null,
  }
}
export function formatReturn(value, locale = 'en-US') {
  if (value == null || !Number.isFinite(Number(value))) return '—'
  const n = Number(value)
  return (
    (n > 0 ? '+' : '') +
    new Intl.NumberFormat(
      locale,
      n !== 0 && Math.abs(n) < 0.01
        ? { maximumSignificantDigits: 2 }
        : { maximumFractionDigits: 2 },
    ).format(n) +
    '%'
  )
}
export const isDemoSymbol = (symbol) => demoPattern.test(String(symbol ?? '').toUpperCase())
export const originName = (origin) =>
  ({ scanner: 'Scanner', research: 'Research', manual: 'Manual' })[origin] || 'Manual'

// Analytics use only verified calendar dates and explicitly reported numeric
// outcomes. No position sizes, account balances, market quotes or compounding.
function reportedClose(row, today) {
  const value = row.return_pct
  return (
    validDate(row.closed_on) &&
    row.closed_on <= today &&
    (typeof value === 'number' || (typeof value === 'string' && value.trim() !== '')) &&
    Number.isFinite(Number(value)) &&
    Number(value) >= -100 &&
    Number(value) <= 100000
  )
}

export function performanceYears(rows, practice, today = localDate()) {
  const years = new Set([today.slice(0, 4)])
  for (const row of rows) {
    if (row.practice === practice && reportedClose(row, today)) years.add(row.closed_on.slice(0, 4))
  }
  return [...years].sort((a, b) => b.localeCompare(a))
}

// Select eligible closes, group by calendar period and derive the reported performance statistics.
export function tradingPerformance(
  rows,
  { practice = false, year = 'all', month = 'all', today = localDate() } = {},
) {
  const selected = rows.filter((row) => row.practice === practice)
  const closed = selected
    .filter(
      (row) =>
        reportedClose(row, today) &&
        (year === 'all' ||
          (row.closed_on.startsWith(year + '-') &&
            (month === 'all' || row.closed_on.startsWith(year + '-' + month + '-')))),
    )
    .sort(
      (a, b) =>
        a.closed_on.localeCompare(b.closed_on) ||
        String(a.symbol ?? '').localeCompare(String(b.symbol ?? '')) ||
        String(a.id ?? '').localeCompare(String(b.id ?? '')),
    )
  // Monthly values are more useful for a new journal. Switch an all-time
  // chart with more than 24 active months to annual averages for readability.
  const activeMonths = new Set(closed.map((row) => row.closed_on.slice(0, 7))).size
  const grouping =
    year === 'all' ? (activeMonths > 24 ? 'year' : 'month') : month === 'all' ? 'month' : 'day'
  const groups = new Map()
  let total = 0,
    positive = 0,
    negative = 0,
    days = 0,
    dated = 0,
    best = null,
    worst = null
  for (const row of closed) {
    const value = Number(row.return_pct)
    total += value
    if (value > 0) positive++
    if (value < 0) negative++
    const holding = daysBetween(row.opened_on, row.closed_on)
    if (holding !== null) {
      days += holding
      dated++
    }
    const trade = { symbol: row.symbol, closedOn: row.closed_on, returnPct: value }
    if (best === null || value > best.returnPct) best = trade
    if (worst === null || value < worst.returnPct) worst = trade
    const key = row.closed_on.slice(0, grouping === 'year' ? 4 : grouping === 'month' ? 7 : 10)
    const group = groups.get(key) ?? { key, count: 0, total: 0, positive: 0 }
    group.count++
    group.total += value
    if (value > 0) group.positive++
    groups.set(key, group)
  }
  const count = closed.length
  return {
    open: selected.filter((row) => row.closed_on == null).length,
    // Keep every close, including repeat symbols and same-day exits.
    positions: closed.map((row, index) => ({
      key: String(row.id ?? index),
      symbol: row.symbol,
      closedOn: row.closed_on,
      returnPct: Number(row.return_pct),
    })),
    closed: count,
    positive,
    negative,
    flat: count - positive - negative,
    average: count ? total / count : null,
    winRate: count ? (100 * positive) / count : null,
    averageHoldingDays: dated ? days / dated : null,
    holdingCount: dated,
    best,
    worst,
    grouping,
    periods: [...groups.values()].map(({ key, count, total, positive }) => ({
      key,
      count,
      average: total / count,
      positive,
    })),
  }
}

export function formatPercentage(value, locale = 'en-US') {
  return value == null || !Number.isFinite(value)
    ? '—'
    : new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value) + '%'
}

export function formatHoldingDays(value, locale = 'en-US') {
  return value == null || !Number.isFinite(value)
    ? '—'
    : new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value) +
        ' ' +
        (locale.startsWith('es') ? (value === 1 ? 'día' : 'días') : value === 1 ? 'day' : 'days')
}

// Plot all values against a shared zero. A flat period is not missing data.
// Don't impose a lower value bound that would crop an extreme reported return.
export function returnChartScale(periods) {
  const values = periods.map((period) => period.average)
  let min = Math.min(0, ...values),
    max = Math.max(0, ...values)
  if (min === max) {
    min = -1
    max = 1
  }
  const y = (value) => (100 * (max - value)) / (max - min)
  return {
    min,
    max,
    zero: y(0),
    bar(value) {
      const valueY = y(value),
        zero = y(0)
      return { top: Math.min(valueY, zero), height: Math.abs(valueY - zero) }
    },
  }
}
