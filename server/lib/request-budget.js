/**
 * Provider request budget
 *
 * Tracks the local rolling 24-hour call count and persists it across restarts. The provider’s own
 * rate limit remains authoritative.
 */

import { ProviderError } from './fmp.js'

const DAY = 24 * 60 * 60_000

// Conservative local rolling-24-hour limit; other clients using the same API key
// are outside this meter. Provider 429 remains authoritative.
export function createRequestBudget({ limit = 230, now = Date.now, store } = {}) {
  let times = store?.read() ?? []
  if (!Array.isArray(times) || times.some((t) => !Number.isFinite(t)))
    throw new Error('Invalid local API budget ledger.')
  function prune() {
    times = times.filter((t) => t > now() - DAY)
  }
  return {
    take() {
      prune()
      if (times.length >= limit)
        throw new ProviderError(
          429,
          'LOCAL_BUDGET',
          'BUY reached its local 24-hour API safety budget. Try again after the next allowance becomes available.',
        )
      const next = [...times, now()]
      store?.write(next)
      times = next
    },
    status() {
      prune()
      return {
        used: times.length,
        limit,
        nextAvailableAt: times.length ? new Date(times[0] + DAY).toISOString() : null,
      }
    },
  }
}
