import { testAuth, testHeaders } from './auth-fixture.js'
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createFmpClient, normaliseQuote, parseSymbol } from '../lib/fmp.js'
import { createApp } from '../app.js'

const sample = {
  symbol: 'AAPL',
  name: 'Test fixture',
  exchange: 'NASDAQ',
  price: 100,
  yearHigh: 125,
  yearLow: 80,
  changePercentage: -1,
  marketCap: 1e12,
  timestamp: 1700000000,
  volume: 100,
}
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

describe('FMP client', () => {
  it('validates symbols', () => {
    assert.equal(parseSymbol(' nvda '), 'NVDA')
    assert.throws(() => parseSymbol('../token'), { code: 'INVALID_SYMBOL' })
    assert.throws(() => parseSymbol(['AAPL', 'NVDA']), { code: 'INVALID_SYMBOL' })
  })

  it('normalises provider quote and calculates 52-week distances', () => {
    const quote = normaliseQuote([sample], 'AAPL', '2026-01-01T00:00:00.000Z')
    assert.equal(quote.price, 100)
    assert.ok(Math.abs(quote.fromHighPct + 20) < 1e-10)
    assert.ok(Math.abs(quote.fromLowPct - 25) < 1e-10)
    assert.equal(quote.currency, 'USD')
    assert.equal(quote.marketTimestamp, '2023-11-14T22:13:20.000Z')
    assert.equal(normaliseQuote([{ ...sample, yearHigh: null }], 'AAPL', '').fromHighPct, null)
  })

  it('does not make a request if the key is missing', async () => {
    const client = createFmpClient({
      fetchImpl: async () => assert.fail('Unexpected outbound request'),
    })
    await assert.rejects(client.quote('AAPL'), { code: 'NOT_CONFIGURED' })
  })

  it('uses the fixed documented endpoint and caches successful results', async () => {
    let calls = 0
    const client = createFmpClient({
      apiKey: 'fixture-key',
      fetchImpl: async (url) => {
        calls++
        assert.equal(url.origin, 'https://financialmodelingprep.com')
        assert.equal(url.pathname, '/stable/quote')
        assert.equal(url.searchParams.get('symbol'), 'AAPL')
        assert.equal(url.searchParams.get('apikey'), 'fixture-key')
        return json([sample])
      },
    })
    assert.equal((await client.quote('AAPL')).cached, false)
    assert.equal((await client.quote('AAPL')).cached, true)
    assert.equal(calls, 1)
  })

  it('sanitises 401 responses and does not fall back', async () => {
    let calls = 0
    const client = createFmpClient({
      apiKey: 'fixture-key',
      fetchImpl: async () => {
        calls++
        return json({ message: 'secret fixture-key' }, 401)
      },
    })
    await assert.rejects(
      client.quote('AAPL'),
      (error) => error.code === 'INVALID_API_KEY' && !error.message.includes('fixture-key'),
    )
    assert.equal(calls, 1)
  })

  it('sanitises rate limit errors', async () => {
    const client = createFmpClient({ apiKey: 'fixture-key', fetchImpl: async () => json({}, 429) })
    await assert.rejects(client.quote('AAPL'), { code: 'RATE_LIMITED' })
  })

  it('falls back to explicitly labelled historical EOD on restricted quote access', async () => {
    const client = createFmpClient({
      apiKey: 'fixture-key',
      fetchImpl: async (url) => {
        if (url.pathname === '/stable/quote') return json({}, 403)
        assert.equal(url.pathname, '/stable/historical-price-eod/light')
        return json([
          { symbol: 'AAPL', date: '2026-01-02', price: 100, volume: 123 },
          { symbol: 'AAPL', date: '2026-01-01', price: 90 },
        ])
      },
    })
    const quote = await client.quote('AAPL')
    assert.equal(quote.dataType, 'end-of-day')
    assert.equal(quote.marketDate, '2026-01-02')
    assert.equal(quote.price, 100)
    assert.equal(quote.yearLow, null)
    assert.equal(quote.marketCap, null)
  })

  it('returns a clear error for malformed or missing quotes', async () => {
    const bad = createFmpClient({
      apiKey: 'fixture-key',
      fetchImpl: async () => json({ error: 'fixture-key' }),
    })
    await assert.rejects(bad.quote('AAPL'), { code: 'INVALID_DATA' })
    const empty = createFmpClient({ apiKey: 'fixture-key', fetchImpl: async () => json([]) })
    await assert.rejects(empty.quote('AAPL'), { code: 'NO_QUOTE' })
  })

  it('serves JSON through Express without disclosing configuration secrets', async () => {
    const client = createFmpClient({ apiKey: 'fixture-key', fetchImpl: async () => json([sample]) })
    const server = createApp({ client, auth: testAuth }).listen(0, '127.0.0.1')
    try {
      await new Promise((resolve) => server.once('listening', resolve))
      const base = `http://127.0.0.1:${server.address().port}`
      const status = await (await fetch(base + '/api/status', { headers: testHeaders })).json()
      assert.deepEqual(status, { provider: 'Financial Modeling Prep', configured: true })
      const response = await fetch(base + '/api/quote?symbol=AAPL', { headers: testHeaders })
      assert.equal(response.status, 200)
      const raw = await response.text()
      assert.ok(!raw.includes('fixture-key'))
      assert.equal(JSON.parse(raw).price, 100)
      assert.equal(
        (await fetch(base + '/api/quote?symbol=bad%2Fvalue', { headers: testHeaders })).status,
        400,
      )
    } finally {
      await new Promise((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      )
    }
  })
})

describe('Long-range chart and scanner coverage', () => {
  const historical = [
    { symbol: 'AAPL', date: '2026-12-15', price: 120 },
    { symbol: 'AAPL', date: '2021-12-16', price: 100 },
    { symbol: 'BAD', date: '2020-01-01', price: 500 },
    { symbol: 'AAPL', date: '2026-12-32', price: 500 },
    { symbol: 'AAPL', date: '2025-01-01', price: null },
  ]
  it('requests 20 years, retries restricted range with five years, sorts real points and caches', async () => {
    const ranges = []
    const client = createFmpClient({
      apiKey: 'fixture',
      now: () => Date.parse('2026-12-16'),
      fetchImpl: async (url) => {
        ranges.push(url.searchParams.get('from'))
        assert.equal(url.pathname, '/stable/historical-price-eod/light')
        return ranges.length === 1 ? json({}, 402) : json(historical)
      },
    })
    const data = await client.priceHistory('AAPL')
    assert.deepEqual(ranges, ['2006-12-16', '2021-12-15'])
    assert.equal(data.requestedYears, 5)
    assert.deepEqual(data.points, [
      { date: '2021-12-16', price: 100 },
      { date: '2026-12-15', price: 120 },
    ])
    assert.equal(data.from, '2021-12-16')
    assert.deepEqual(await client.priceHistory('AAPL'), data)
    assert.equal(ranges.length, 2)
  })
  it('does not spend a fallback call for restricted symbols in the automatic scan', async () => {
    let calls = 0
    const client = createFmpClient({
      apiKey: 'fixture',
      fetchImpl: async () => {
        calls++
        return json({}, 402)
      },
    })
    await assert.rejects(client.scanQuote('CRM'), { code: 'ENDPOINT_RESTRICTED' })
    assert.equal(calls, 1)
  })
  it('applies the local budget before every provider request and does not retry local limits', async () => {
    let calls = 0
    const client = createFmpClient({
      apiKey: 'fixture',
      takeRequest: () => {
        throw Object.assign(new Error('Local budget'), { code: 'LOCAL_BUDGET' })
      },
      fetchImpl: async () => {
        calls++
        return json(historical)
      },
    })
    await assert.rejects(client.priceHistory('AAPL'), { code: 'LOCAL_BUDGET' })
    assert.equal(calls, 0)
  })
})
