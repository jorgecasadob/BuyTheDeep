import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  parseWatchlist,
  initialScreen,
  scanWatchlist,
  sortedResults,
  MAX_WATCHLIST,
} from '../../src/lib/scanner.js'

const settings = { minMarketCap: 10e9, minDiscount: 15, maxAnalyses: 2 }
const sample = { currency: 'USD', marketCap: 100e9, price: 80, yearHigh: 100 }
const quote = (symbol, fields = {}) => ({ ...sample, ...fields, symbol })
const analysis = (symbol, score = 70, state = 'incomplete') => ({
  quote: quote(symbol),
  score: { earnedPoints: score, availablePoints: 95, state },
})

describe('Watchlist scanner', () => {
  it('deduplicates and validates all tickers', () => {
    assert.deepEqual(parseWatchlist(' nvda, AMD\nINTC;NVDA '), ['NVDA', 'AMD', 'INTC'])
    assert.throws(() => parseWatchlist('AAPL, invalid/url'))
    assert.throws(() =>
      parseWatchlist(Array.from({ length: MAX_WATCHLIST + 1 }, (_, i) => 'X' + i).join(',')),
    )
  })
  it('screens currency, market capitalisation and quote discount correctly', () => {
    assert.equal(initialScreen(sample, settings).status, 'shortlisted')
    assert.equal(initialScreen({ ...sample, marketCap: 1e9 }, settings).status, 'filtered')
    assert.equal(initialScreen({ ...sample, price: 95 }, settings).status, 'filtered')
    assert.equal(initialScreen({ ...sample, currency: null }, settings).status, 'unavailable')
    assert.equal(initialScreen({ ...sample, yearHigh: null }, settings).status, 'unavailable')
    assert.equal(initialScreen({ ...sample, price: 85 }, settings).status, 'shortlisted')
  })
  it('checks quotes first and analyses only the top price candidates within the limit', async () => {
    const calls = []
    const result = await scanWatchlist({
      symbols: ['AAA', 'BBB', 'CCC', 'DDD', 'EEE'],
      ...settings,
      request: async (endpoint, symbol) => {
        calls.push([endpoint, symbol])
        if (endpoint === 'analyse') return analysis(symbol)
        const prices = { AAA: 95, BBB: 70, CCC: 60, DDD: 50, EEE: 45 }
        return quote(symbol, {
          price: prices[symbol],
          ...(symbol === 'EEE' ? { marketCap: 2e9 } : {}),
        })
      },
    })
    assert.deepEqual(
      calls.map((c) => c[0]),
      ['quote', 'quote', 'quote', 'quote', 'quote', 'analyse', 'analyse'],
    )
    assert.deepEqual(
      calls.slice(-2).map((c) => c[1]),
      ['DDD', 'CCC'],
    )
    assert.equal(result.rows.find((row) => row.symbol === 'BBB').status, 'shortlisted')
    assert.equal(result.rows.filter((row) => row.analysis).length, 2)
    assert.equal(result.stage, 'complete')
  })
  it('stops issuing requests on the provider rate limit', async () => {
    let calls = 0
    const result = await scanWatchlist({
      symbols: ['AAA', 'BBB', 'CCC'],
      ...settings,
      request: async (endpoint, symbol) => {
        if (++calls === 2) throw Object.assign(new Error('Rate limited'), { code: 'RATE_LIMITED' })
        return quote(symbol)
      },
    })
    assert.equal(calls, 2)
    assert.equal(result.stage, 'stopped')
    assert.equal(result.completedQuotes, 1)
  })
  it('stops starting requests after cancel', async () => {
    const controller = new AbortController()
    let calls = 0
    const result = await scanWatchlist({
      symbols: ['AAA', 'BBB', 'CCC'],
      ...settings,
      signal: controller.signal,
      request: async (endpoint, symbol) => {
        calls++
        controller.abort()
        return quote(symbol)
      },
    })
    assert.equal(calls, 1)
    assert.equal(result.stage, 'stopped')
  })
  it('retains failed analyses without falsely labelling them confirmed matches', async () => {
    const report = await scanWatchlist({
      symbols: ['AAA'],
      ...settings,
      request: async (endpoint, symbol) =>
        endpoint === 'quote' ? quote(symbol) : analysis(symbol, 95, 'fails-gates'),
    })
    assert.equal(report.rows[0].reason, 'Fails one or more strategy gates')
    assert.equal(report.rows[0].analysis.score.state, 'fails-gates')
  })
  it('sorts incomplete assessments before failed gates and uses earned points', () => {
    const results = sortedResults([
      { symbol: 'AAA', analysis: analysis('AAA', 99, 'fails-gates') },
      { symbol: 'BBB', analysis: analysis('BBB', 70) },
      { symbol: 'CCC', analysis: analysis('CCC', 80) },
    ])
    assert.deepEqual(
      results.map((r) => r.symbol),
      ['CCC', 'BBB', 'AAA'],
    )
  })
})
