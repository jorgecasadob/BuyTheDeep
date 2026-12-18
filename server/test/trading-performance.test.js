import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  tradingPerformance,
  performanceYears,
  formatPercentage,
  formatHoldingDays,
  returnChartScale,
} from '../../src/lib/trading-log.js'

const today = '2026-12-16'
const trade = (symbol, opened, closed, value, practice = false) => ({
  symbol,
  opened_on: opened,
  closed_on: closed,
  return_pct: value,
  practice,
})
const rows = [
  trade('NVDA', '2025-12-27', '2026-01-03', 10),
  trade('AMD', '2026-01-01', '2026-01-11', '-5'),
  trade('INTC', '2026-01-11', '2026-01-11', 0),
  trade('AAPL', '2026-02-01', '2026-02-05', 15),
  trade('MSFT', '2025-12-29', '2025-12-31', 2),
  trade('ORCL', '2026-11-29', null, null),
  trade('DEMO01', '2026-01-11', '2026-01-11', 80, true),
  trade('DEMO02', '2026-01-12', null, null, true),
]
test('all-time performance computes unweighted wins, losses, flats, holding days and extreme trades', () => {
  const result = tradingPerformance(rows, { today })
  assert.equal(result.open, 1)
  assert.equal(result.closed, 5)
  assert.equal(result.positive, 3)
  assert.equal(result.negative, 1)
  assert.equal(result.flat, 1)
  assert.equal(result.average, 22 / 5)
  assert.equal(result.winRate, 60)
  assert.equal(result.averageHoldingDays, 23 / 5)
  assert.deepEqual(result.best, { symbol: 'AAPL', closedOn: '2026-02-05', returnPct: 15 })
  assert.deepEqual(result.worst, { symbol: 'AMD', closedOn: '2026-01-11', returnPct: -5 })
  assert.equal(result.grouping, 'month')
  assert.deepEqual(result.periods, [
    { key: '2025-12', count: 1, average: 2, positive: 1 },
    { key: '2026-01', count: 3, average: 5 / 3, positive: 1 },
    { key: '2026-02', count: 1, average: 15, positive: 1 },
  ])
})

test('filters by closing calendar year or month and groups by month/day, not opening date', () => {
  assert.deepEqual(performanceYears(rows, false, today), ['2026', '2025'])
  const year = tradingPerformance(rows, { year: '2026', today })
  assert.equal(year.closed, 4)
  assert.equal(year.average, 5)
  assert.equal(year.winRate, 50)
  assert.equal(year.grouping, 'month')
  assert.deepEqual(year.periods, [
    { key: '2026-01', count: 3, average: 5 / 3, positive: 1 },
    { key: '2026-02', count: 1, average: 15, positive: 1 },
  ])
  const month = tradingPerformance(rows, { year: '2026', month: '01', today })
  assert.equal(month.closed, 3)
  assert.equal(month.open, 1)
  assert.equal(month.grouping, 'day')
  assert.deepEqual(month.periods, [
    { key: '2026-01-03', count: 1, average: 10, positive: 1 },
    { key: '2026-01-11', count: 2, average: -2.5, positive: 0 },
  ])
  const none = tradingPerformance(rows, { year: '2026', month: '03', today })
  assert.equal(none.closed, 0)
  assert.equal(none.winRate, null)
  assert.equal(none.average, null)
  assert.equal(none.averageHoldingDays, null)
  assert.equal(none.best, null)
  assert.equal(none.worst, null)
  assert.deepEqual(none.periods, [])
})

test('practice and actual results never mix; no optional analytics consent needed for own results', () => {
  const practice = tradingPerformance(rows, { practice: true, today })
  assert.equal(practice.closed, 1)
  assert.equal(practice.open, 1)
  assert.equal(practice.average, 80)
  assert.equal(practice.winRate, 100)
  assert.equal(practice.averageHoldingDays, 0)
  assert.deepEqual(performanceYears(rows, true, today), ['2026'])
  const personal = tradingPerformance(
    rows.map((r) => ({ ...r, share_outcome: false })),
    { today },
  )
  assert.equal(personal.closed, 5)
})
test('invalid, future and missing reported returns are excluded; zero remains a non-win', () => {
  const sample = [
    trade('MISSING', '2026-01-01', '2026-01-05', null),
    trade('EMPTY', '2026-01-01', '2026-01-05', ''),
    trade('UNDEFINED', '2026-01-01', '2026-01-05', undefined),
    trade('BAD', '2026-01-01', '2026-01-05', 'NaN'),
    trade('BOOL', '2026-01-01', '2026-01-05', true),
    trade('FUTURE', '2026-12-01', '2026-12-17', 10),
    trade('INVALIDDATE', '2026-01-01', '2026-02-30', 10),
    trade('OUTSIDE', '2026-01-01', '2026-01-05', -101),
    trade('FLAT', '2026-01-05', '2026-01-05', '0'),
  ]
  const result = tradingPerformance(sample, { today })
  assert.equal(result.closed, 1)
  assert.equal(result.winRate, 0)
  assert.equal(result.average, 0)
  assert.equal(result.averageHoldingDays, 0)
  assert.deepEqual(result.periods, [{ key: '2026-01', count: 1, average: 0, positive: 0 }])
  assert.equal(formatPercentage(null), '—')
  assert.equal(formatPercentage(0), '0%')
  assert.equal(formatPercentage(100 / 3), '33.33%')
  assert.equal(formatHoldingDays(0), '0 days')
  assert.equal(formatHoldingDays(1), '1 day')
  assert.equal(formatHoldingDays(1.25), '1.3 days')
  assert.equal(formatHoldingDays(null), '—')
})
test('holding periods use valid opening dates and equal close dates; ties are stable', () => {
  const sample = [
    trade('A', '2026-04-04', '2026-04-04', 2),
    trade('B', '2026-04-05', '2026-04-04', 2),
    trade('C', 'bad-date', '2026-04-04', 2),
  ]
  const a = tradingPerformance(sample, { today })
  const b = tradingPerformance([...sample].reverse(), { today })
  assert.deepEqual(a, b)
  assert.equal(a.closed, 3)
  assert.equal(a.holdingCount, 1)
  assert.equal(a.averageHoldingDays, 0)
  assert.equal(a.best.symbol, 'A')
})
test('chart shares a true zero baseline and handles mixed, all-loss, all-gain and flat series', () => {
  let scale = returnChartScale([{ average: -5 }, { average: 10 }])
  assert.equal(scale.min, -5)
  assert.equal(scale.max, 10)
  assert.ok(Math.abs(scale.zero - 200 / 3) < 1e-10)
  assert.deepEqual(scale.bar(0), { top: scale.zero, height: 0 })
  assert.equal(scale.bar(10).top, 0)
  assert.ok(Math.abs(scale.bar(-5).top + scale.bar(-5).height - 100) < 1e-10)
  scale = returnChartScale([{ average: -100 }])
  assert.equal(scale.zero, 0)
  assert.deepEqual(scale.bar(-100), { top: 0, height: 100 })
  scale = returnChartScale([{ average: 100000 }])
  assert.equal(scale.zero, 100)
  assert.deepEqual(scale.bar(100000), { top: 0, height: 100 })
  scale = returnChartScale([{ average: 0 }])
  assert.equal(scale.zero, 50)
  assert.deepEqual(scale.bar(0), { top: 50, height: 0 })
})

test('all-time charts with over 24 active months automatically use annual trade-weighted averages', () => {
  const sample = Array.from({ length: 25 }, (_, i) => {
    const date = new Date(Date.UTC(2023, i, 1)).toISOString().slice(0, 10)
    return trade('NVDA', date, date, i)
  })
  // Another trade in January 2023: the annual average weights all trades,
  // not the average of monthly averages.
  sample.push(trade('AMD', '2023-01-01', '2023-01-02', 100))
  const result = tradingPerformance(sample, { today })
  assert.equal(result.grouping, 'year')
  assert.deepEqual(result.periods, [
    { key: '2023', count: 13, average: 166 / 13, positive: 12 },
    { key: '2024', count: 12, average: 17.5, positive: 12 },
    { key: '2025', count: 1, average: 24, positive: 1 },
  ])
})

test('Ten December closes retain every return even for a repeated symbol on one day', () => {
  const returns = [3, 6, 0, -1, -8, 2, 7, 5, 10, 12]
  const trades = returns.map((n, id) => ({ ...trade('MSFT', '2026-12-01', '2026-12-09', n), id }))
  const result = tradingPerformance([...trades, ...rows], { today, year: '2026', month: '12' })
  assert.deepEqual(
    result.positions.map((p) => p.returnPct),
    returns,
  )
  assert.equal(new Set(result.positions.map((p) => p.key)).size, 10)
  assert.equal(result.periods.length, 1)
  assert.equal(result.average, 3.6)
})
