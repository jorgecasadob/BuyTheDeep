import { testAuth, testHeaders } from './auth-fixture.js'
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { ema, atr, analyseResearch } from '../lib/analysis.js'
import { createResearchService } from '../lib/research-service.js'
import { createFmpClient } from '../lib/fmp.js'
import { createApp } from '../app.js'

const symbol = 'AAPL'
const quote = {
  symbol,
  name: 'Test company',
  currency: 'USD',
  price: 90,
  marketCap: 1e11,
  yearHigh: 140,
  yearLow: 85,
}
const yr = (year) => ({
  symbol,
  date: `${year}-09-30`,
  fiscalYear: year,
  period: 'FY',
  reportedCurrency: 'USD',
})
const stock = {
  profile: [{ symbol, sector: 'Technology', companyName: 'Fixture', currency: 'USD' }],
  ratiosTtm: [{ symbol, priceToEarningsRatioTTM: 15 }],
  ratiosAnnual: [2025, 2024, 2023].map((year) => ({ ...yr(year), priceToEarningsRatio: 25 })),
  history: Array.from({ length: 50 }, (_, i) => ({
    symbol,
    date: new Date(Date.UTC(2026, 0, i + 1)).toISOString().slice(0, 10),
    close: 100,
    high: 102,
    low: 98,
    volume: 1000,
  })),
  income: [2025, 2024].map((year) => ({
    ...yr(year),
    revenue: year === 2025 ? 110 : 100,
    netIncome: 20,
    ebitda: 25,
    eps: 2,
  })),
  balance: [
    {
      ...yr(2025),
      totalDebt: 20,
      cashAndCashEquivalents: 10,
      totalAssets: 120,
      totalLiabilities: 40,
    },
  ],
  cashFlow: [{ ...yr(2025), freeCashFlow: 15, operatingCashFlow: 22 }],
}

describe('BUY analysis', () => {
  it('calculates EMA and ATR using chronological daily values', () => {
    assert.equal(ema(Array(30).fill(100)), 100)
    assert.equal(ema([1, 2, 3], 2), 2.5)
    assert.equal(ema([1], 21), null)
    assert.equal(atr(stock.history), 4)
    assert.equal(atr(stock.history.slice(0, 5)), null)
  })

  it('uses only available points and never passes the ownership gate', () => {
    const result = analyseResearch({ quote, data: stock })
    assert.equal(result.metrics.ema21, 100)
    assert.ok(Math.abs(result.metrics.emaOffset + 10) < 1e-8)
    assert.equal(result.metrics.atrPct, 4)
    assert.equal(result.metrics.medianPe, 25)
    assert.equal(result.metrics.sharesOwned, null)
    assert.equal(result.score.availablePoints, 95)
    assert.equal(result.score.state, 'incomplete')
    assert.ok(result.score.earnedPoints <= 95)
    assert.equal(result.score.gates.find((g) => g.label.includes('Institutional')).state, 'unknown')
    assert.equal(result.financials[0].year, '2025')
    assert.equal(result.financials[0].revenue, 110)
  })

  it('preserves all five distinct annual FMP fiscal years for comparison, including string fiscalYear values', () => {
    const years = ['2026', '2025', '2024', '2023', '2022']
    const data = {
      ...stock,
      income: years.map((year) => ({ ...yr(year), revenue: 110, netIncome: 20 })),
      balance: years.map((year) => ({ ...yr(year), totalAssets: 120, totalDebt: 20 })),
      cashFlow: years.map((year) => ({ ...yr(year), freeCashFlow: 15 })),
    }
    const report = analyseResearch({ quote, data })
    assert.deepEqual(
      report.financials.map((period) => period.year),
      years,
    )
    assert.equal(report.financials[4].revenue, 110)
    assert.equal(report.financials[4].freeCashFlow, 15)
  })

  it('marks adverse fundamentals and negative P/E as failing the gates', () => {
    const data = {
      ...stock,
      income: [{ ...stock.income[0], netIncome: -20 }],
      ratiosTtm: [{ symbol, priceToEarningsRatioTTM: -5 }],
    }
    const result = analyseResearch({ quote, data })
    assert.equal(result.score.state, 'fails-gates')
    assert.equal(result.score.parts.find((p) => p.label === 'Valuation').points, 0)
  })

  it('does not imply zero values for missing data or compute across mismatched financial years', () => {
    const data = { ...stock, balance: [{ ...yr(2024), totalDebt: 20, cashAndCashEquivalents: 10 }] }
    const result = analyseResearch({ quote, data })
    assert.equal(result.metrics.debtRatio, null)
    assert.equal(result.score.parts.find((p) => p.label === 'Debt sustainability').points, null)
    assert.ok(result.score.availablePoints < 95)
    const missing = analyseResearch({
      quote: { ...quote, yearHigh: null, yearLow: null },
      data: {},
    })
    assert.equal(missing.metrics.pe, null)
    assert.equal(missing.metrics.ema21, null)
    assert.equal(missing.score.state, 'incomplete')
  })

  it('skips cash flow and debt scoring for financial companies', () => {
    const data = { ...stock, profile: [{ symbol, sector: 'Financial Services' }] }
    const result = analyseResearch({ quote, data })
    assert.equal(result.metrics.debtRatio, null)
    assert.equal(result.score.parts.find((p) => p.label === 'Free cash flow').points, null)
    assert.equal(result.score.availablePoints, 75)
  })

  it('caches separate company analysis requests', async () => {
    let count = 0
    const client = {
      quote: async () => quote,
      research: async () => {
        count++
        return { data: stock, issues: [] }
      },
    }
    const research = createResearchService({ client })
    assert.equal((await research.analyse('AAPL')).cached, false)
    assert.equal((await research.analyse('aapl')).cached, true)
    assert.equal(count, 1)
  })

  it('retains partial data and sanitises unavailable dataset errors', async () => {
    const client = createFmpClient({
      apiKey: 'fixture-secret',
      fetchImpl: async (url) => {
        if (url.pathname === '/stable/profile')
          return new Response('fixture-secret', { status: 402 })
        return new Response('[]')
      },
    })
    const { data, issues } = await client.research(symbol)
    assert.deepEqual(data.profile, [])
    assert.deepEqual(issues, [{ dataset: 'profile', code: 'ENDPOINT_RESTRICTED' }])
    assert.ok(!JSON.stringify(issues).includes('fixture-secret'))
  })

  it('serves a single-company analysis over the local Express API', async () => {
    const client = {
      configured: true,
      quote: async () => quote,
      research: async () => ({ data: stock, issues: [] }),
    }
    const server = createApp({ client, auth: testAuth }).listen(0, '127.0.0.1')
    try {
      await new Promise((resolve) => server.once('listening', resolve))
      const response = await fetch(
        `http://127.0.0.1:${server.address().port}/api/analyse?symbol=AAPL`,
        { headers: testHeaders },
      )
      assert.equal(response.status, 200)
      const result = await response.json()
      assert.equal(result.score.state, 'incomplete')
      assert.equal(result.score.availablePoints, 95)
    } finally {
      await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())))
    }
  })
})

it('rejects gaps and unmatched statement currencies', () => {
  const data = {
    ...stock,
    income: [stock.income[0], { ...yr(2023), revenue: 100 }],
    balance: [{ ...stock.balance[0], reportedCurrency: 'JPY' }],
  }
  const report = analyseResearch({ quote, data })
  assert.equal(report.metrics.revenueGrowth, null)
  assert.equal(report.metrics.debtRatio, null)
  assert.equal(report.financialCurrency, null)
})
