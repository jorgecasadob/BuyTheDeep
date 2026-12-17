// Test oracle: frozen v0.8.7 JavaScript implementation, never run in production.
import { createDemoClient, DEMO_UNIVERSE } from '../server/lib/demo.js'
import { analyseResearch } from '../server/lib/analysis.js'
import { createMarketScanner } from '../server/lib/market-scanner.js'
import { createResearchService } from '../server/lib/research-service.js'
import { UNIVERSE, SCAN_SETTINGS } from '../server/lib/universe.js'
import { COUNTRY_CODES } from '../src/lib/countries.js'
import { RISK_DISCLOSURE_VERSION } from '../src/lib/risk-disclosure.js'
import { strategy } from '../src/config/strategy.js'
import { createHash } from 'node:crypto'

const now = () => Date.parse('2026-12-17T12:00:00Z')
const client = createDemoClient({ now })
const reports = []
for (const symbol of DEMO_UNIVERSE) {
  const quote = await client.quote(symbol)
  const { data, issues } = await client.research(symbol)
  const history = await client.priceHistory(symbol)
  // Stable decimal encoding checks every daily observation, not just endpoints.
  const hash = createHash('sha256')
    .update(history.points.map(({ date, price }) => date + ':' + price.toFixed(2)).join('\n'))
    .digest('hex')
  reports.push({ symbol, quote, data, report: analyseResearch({ quote, data, issues, now }), hash })
}

const { quote, data } = reports[0]
const variants = [
  {},
  { ...data, balance: data.balance.slice(1), cashFlow: [] },
  { ...data, profile: [{ symbol: quote.symbol, sector: 'Financial Services' }] },
  {
    ...data,
    income: [{ ...data.income[0], netIncome: -1 }],
    ratiosTtm: [{ symbol: quote.symbol, priceToEarningsRatioTTM: -5 }],
  },
  { ...data, history: data.history.slice(0, 5), ratiosAnnual: [] },
  { ...data, income: [...data.income].reverse(), balance: [...data.balance].reverse() },
]
const variantReports = variants.map((data) => ({
  data,
  report: analyseResearch({ quote, data, now }),
}))
const scanner = createMarketScanner({
  client,
  research: createResearchService({ client, now }),
  universe: DEMO_UNIVERSE,
  now,
})
scanner.start()
for (let i = 0; i < 500 && !scanner.snapshot().finishedAt; i++) {
  await new Promise((resolve) => setTimeout(resolve, 5))
}
const scan = scanner.snapshot()
if (!scan.finishedAt) throw new Error('Reference scanner did not finish')
console.log(
  JSON.stringify({
    reports,
    variantReports,
    scan,
    universe: UNIVERSE,
    settings: SCAN_SETTINGS,
    countryCodes: COUNTRY_CODES,
    riskVersion: RISK_DISCLOSURE_VERSION,
    strategy,
  }),
)
