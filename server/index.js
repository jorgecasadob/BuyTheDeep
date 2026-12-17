/**
 * Server entry point
 *
 * Selects local research or hosted synthetic mode, validates the listening port, and starts the
 * Express service. Live market credentials stay server-side.
 */

import { createApp } from './app.js'
import { createHostedApp } from './lib/hosted.js'
import { createFmpClient } from './lib/fmp.js'
import { createRequestBudget } from './lib/request-budget.js'
import { jsonStore } from './lib/local-cache.js'
import { fileURLToPath } from 'node:url'

// Choose the deployment mode and validate the binding before launching the server.
const hosted =
  process.argv.includes('--serve') ||
  process.env.NODE_ENV === 'production' ||
  process.env.RENDER === 'true'
const port = Number(process.env.PORT || 3001)
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw new Error('PORT must be a valid TCP port.')
const host =
  hosted && (process.env.RENDER === 'true' || process.env.NODE_ENV === 'production')
    ? '0.0.0.0'
    : '127.0.0.1'
// Hosted mode serves synthetic data; local mode uses the budgeted server-side provider.
let app
if (hosted) {
  app = createHostedApp()
} else {
  const local = (name) => jsonStore(fileURLToPath(new URL(name, import.meta.url)))
  const budget = createRequestBudget({ store: local('.request-budget.local') })
  const client = createFmpClient({
    apiKey: process.env.FMP_API_KEY || '',
    takeRequest: budget.take,
  })
  app = createApp({ client, budget, scanStore: local('.market-scan.local') })
}
app.listen(port, host, () => {
  console.log(`BUY THE DEEP server listening at http://${host}:${port}`)
  console.log(
    hosted
      ? process.env.BETA_ACCESS_MODE === 'invited'
        ? 'Invite-only synthetic beta. Live market data disabled.'
        : 'Owner-only synthetic demo. Live market data disabled.'
      : process.env.FMP_API_KEY?.trim()
        ? 'FMP key configured; awaiting first quote request.'
        : 'FMP key missing; see server/.env.example.',
  )
})
