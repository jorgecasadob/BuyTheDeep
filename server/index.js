import { createApp } from './app.js'
import { createFmpClient } from './lib/fmp.js'
import { createRequestBudget } from './lib/request-budget.js'
import { jsonStore } from './lib/local-cache.js'
import { fileURLToPath } from 'node:url'

const local = name => jsonStore(fileURLToPath(new URL(name, import.meta.url)))
const budget = createRequestBudget({ store: local('.request-budget.local') })
const client = createFmpClient({ apiKey: process.env.FMP_API_KEY || '', takeRequest: budget.take })

const port = Number(process.env.PORT || 3001)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be a valid TCP port.')
}
createApp({ client, budget, scanStore: local('.market-scan.local') }).listen(port, '127.0.0.1', () => {
  console.log(`BUY THE DEEP server listening at http://127.0.0.1:${port}`)
  console.log(process.env.FMP_API_KEY?.trim() ? 'FMP key configured; awaiting first quote request.' : 'FMP key missing; see server/.env.example.')
})
