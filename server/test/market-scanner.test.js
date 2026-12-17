import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createMarketScanner } from '../lib/market-scanner.js'
import { createRequestBudget } from '../lib/request-budget.js'
import { UNIVERSE } from '../lib/universe.js'
import { ProviderError } from '../lib/fmp.js'

function store() {
  let value = null
  return {
    read: () => value,
    write: (v) => {
      value = JSON.parse(JSON.stringify(v))
    },
  }
}
async function wait(scanner) {
  for (let i = 0; i < 200; i++) {
    const state = scanner.snapshot()
    if (state.finishedAt) return state
    await new Promise((resolve) => setTimeout(resolve, 1))
  }
  assert.fail('Scanner timed out')
}

describe('Automatic market scan', () => {
  it('uses 70 fixed unique symbols, not watchlist input', () => {
    assert.equal(UNIVERSE.length, 70)
    assert.equal(new Set(UNIVERSE).size, 70)
  })
  it('shares in-flight and persisted scan results; preserves incomplete coverage', async () => {
    const saved = store(),
      calls = []
    let now = Date.parse('2026-12-16T12:00:00Z')
    const client = {
      configured: true,
      scanQuote: async (symbol) => {
        calls.push(symbol)
        if (symbol === 'CCC')
          throw new ProviderError(403, 'ENDPOINT_RESTRICTED', 'Plan restriction')
        return {
          symbol,
          name: symbol,
          price: symbol === 'AAA' ? 70 : 90,
          yearHigh: 100,
          marketCap: 100e9,
          currency: 'USD',
        }
      },
    }
    const research = {
      analyse: async (symbol, { quote }) => {
        assert.equal(quote.symbol, symbol)
        return { quote, score: { state: 'incomplete', earnedPoints: 75, availablePoints: 95 } }
      },
    }
    const options = {
      client,
      research,
      store: saved,
      now: () => now,
      universe: ['AAA', 'BBB', 'CCC'],
      settings: { minMarketCap: 10e9, minDiscount: 15, maxAnalyses: 2 },
    }
    const scanner = createMarketScanner(options)
    scanner.start()
    scanner.start()
    const result = await wait(scanner)
    assert.equal(result.completedQuotes, 3)
    assert.equal(result.completedAnalyses, 1)
    assert.deepEqual(calls, ['AAA', 'BBB', 'CCC'])
    assert.equal(result.rows.find((r) => r.symbol === 'CCC').status, 'error')
    assert.equal(result.rows[0].symbol, 'AAA')
    const restarted = createMarketScanner(options)
    assert.equal(restarted.start().stage, 'complete')
    assert.equal(calls.length, 3)
    now += 25 * 60 * 60_000
    restarted.start()
    await wait(restarted)
    assert.equal(calls.length, 6)
  })
  it('halts at the local safety cap and recognises the precise reason', async () => {
    const client = {
      configured: true,
      scanQuote: async () => {
        throw new ProviderError(429, 'LOCAL_BUDGET', 'Local safety limit')
      },
    }
    const scanner = createMarketScanner({ client, research: {}, universe: ['AAA'] })
    scanner.start()
    const result = await wait(scanner)
    assert.equal(result.stage, 'stopped')
    assert.equal(result.stopReason, 'Local safety limit')
  })
  it('persists rolling request counts across server restarts and releases them after 24 hours', () => {
    let now = 100000000
    const saved = store()
    const options = { limit: 2, now: () => now, store: saved }
    const budget = createRequestBudget(options)
    budget.take()
    budget.take()
    const restarted = createRequestBudget(options)
    assert.equal(restarted.status().used, 2)
    assert.throws(() => restarted.take(), { code: 'LOCAL_BUDGET' })
    now += 24 * 60 * 60_000
    restarted.take()
    assert.equal(restarted.status().used, 1)
  })
})
