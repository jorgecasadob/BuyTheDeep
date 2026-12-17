/**
 * Synthetic market-data provider
 *
 * Creates deterministic fictional quotes, prices and financial statements for the hosted preview.
 * It never requests live market data.
 */

// Fixed, generated examples. Never fetched from a market-data service.
// Fictional symbols, companies, prices and financial statements.
import { ProviderError, parseSymbol } from './fmp.js'

export const DEMO_SOURCE = 'Synthetic demonstration data'
export const DEMO_UNIVERSE = Object.freeze(
  Array.from({ length: 24 }, (_, i) => 'DEMO' + String(i + 1).padStart(2, '0')),
)
const lastDate = '2025-12-31'
const day = 86_400_000
const dates = []
for (let time = Date.parse('2006-01-01'); time <= Date.parse(lastDate); time += day) {
  const d = new Date(time)
  if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) dates.push(d.toISOString().slice(0, 10))
}
const sectors = ['Technology', 'Industrials', 'Consumer Cyclical', 'Healthcare']
const round = (value) => Math.round(value * 100) / 100

export function createDemoClient({ now = Date.now } = {}) {
  const examples = new Map()
  function get(input) {
    const symbol = parseSymbol(input)
    const index = DEMO_UNIVERSE.indexOf(symbol)
    if (index < 0)
      throw new ProviderError(
        404,
        'DEMO_SYMBOL_ONLY',
        'This hosted demonstration uses fictional companies only. Try DEMO01 through DEMO24.',
      )
    if (examples.has(symbol)) return examples.get(symbol)
    const name = 'Fictional ' + sectors[index % sectors.length] + ' Company ' + (index + 1)
    const prices = dates.map((date, i) => {
      const remaining = dates.length - 1 - i
      const trend = (12 + index * 1.5) * (1 + (4.3 * i) / (dates.length - 1))
      const oscillation = 1 + 0.055 * Math.sin(i / 29 + index) + 0.022 * Math.sin(i * 1.13 + index)
      const dip = (index < 21 ? 0.23 + (index % 8) * 0.026 : 0.04) * Math.max(0, 1 - remaining / 45)
      return { date, price: round(trend * oscillation * (1 - dip)) }
    })
    const recent = prices.filter((p) => p.date > '2024-12-31')
    const price = prices.at(-1).price
    const yearHigh = round(Math.max(...recent.map((p) => p.price * 1.015)))
    const yearLow = round(Math.min(...recent.map((p) => p.price * 0.985)))
    const marketCap = (index === 23 ? 6 : 36 + index * 14) * 1e9
    const pe = 11 + (index % 9) * 2
    const yearly = Array.from({ length: 5 }, (_, i) => {
      const year = 2025 - i
      const scale = 1 / 1.07 ** i
      const base = {
        symbol,
        date: year + '-12-31',
        fiscalYear: String(year),
        period: 'FY',
        reportedCurrency: 'USD',
      }
      return {
        base,
        revenue: marketCap * 0.45 * scale,
        netIncome: (marketCap / pe) * scale,
        ebitda: marketCap * 0.13 * scale,
      }
    })
    const example = {
      symbol,
      name,
      prices,
      quote: {
        symbol,
        name,
        source: DEMO_SOURCE,
        simulated: true,
        dataType: 'quote',
        exchange: 'DEMO',
        currency: 'USD',
        price,
        yearHigh,
        yearLow,
        marketCap,
        volume: 1e6 + index * 150_000,
        changePct: 100 * (price / prices.at(-2).price - 1),
        fromHighPct: 100 * (price / yearHigh - 1),
        fromLowPct: 100 * (price / yearLow - 1),
        marketTimestamp: null,
        marketDate: lastDate,
      },
      data: {
        profile: [
          {
            symbol,
            companyName: name,
            sector: sectors[index % sectors.length],
            industry: 'Illustrative business',
            currency: 'USD',
            beta: 1 + index / 25,
            description:
              'This invented company exists only to demonstrate the app. It is not a listed stock and none of its values represent actual market data.',
          },
        ],
        ratiosTtm: [{ symbol, priceToEarningsRatioTTM: pe }],
        ratiosAnnual: yearly.map(({ base }, i) => ({
          ...base,
          priceToEarningsRatio: 22 + (index % 5) + i,
        })),
        history: recent.map(({ date, price: close }) => ({
          symbol,
          date,
          close,
          high: round(close * 1.015),
          low: round(close * 0.985),
          volume: 1e6,
        })),
        income: yearly.map(({ base, revenue, netIncome, ebitda }) => ({
          ...base,
          revenue,
          netIncome,
          ebitda,
          eps: price / pe,
        })),
        balance: yearly.map(({ base, revenue }) => ({
          ...base,
          totalAssets: revenue * 2.2,
          totalLiabilities: revenue * 1.1,
          totalDebt: revenue * 0.3,
          cashAndCashEquivalents: revenue * 0.22,
        })),
        cashFlow: yearly.map(({ base, netIncome }) => ({
          ...base,
          freeCashFlow: netIncome * 1.05,
          operatingCashFlow: netIncome * 1.4,
        })),
      },
    }
    examples.set(symbol, example)
    return example
  }
  const timestamp = () => new Date(now()).toISOString()
  const quote = async (symbol) => ({ ...get(symbol).quote, retrievedAt: timestamp() })
  return {
    configured: true,
    quote,
    scanQuote: quote,
    async research(symbol) {
      return { data: get(symbol).data, issues: [] }
    },
    async priceHistory(input) {
      const { symbol, prices } = get(input)
      return {
        symbol,
        source: DEMO_SOURCE,
        simulated: true,
        requestedYears: 20,
        from: prices[0].date,
        to: prices.at(-1).date,
        points: prices,
        retrievedAt: timestamp(),
      }
    },
  }
}
