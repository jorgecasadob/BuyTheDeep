/**
 * Company research service
 *
 * Combines quotes and provider datasets into a single analysis report, deduplicating concurrent
 * requests and caching recent results.
 */

import { parseSymbol } from './fmp.js'
import { analyseResearch } from './analysis.js'

export function createResearchService({
  client,
  now = Date.now,
  ttlMs = 15 * 60_000,
  maxEntries = 50,
}) {
  // Cache completed analyses and track in-flight work independently.
  const cache = new Map()
  const pending = new Map()
  return {
    async analyse(input, { quote: suppliedQuote } = {}) {
      const symbol = parseSymbol(input)
      const saved = cache.get(symbol)
      if (
        saved?.expires > now() &&
        (!suppliedQuote || saved.result.quote.retrievedAt === suppliedQuote.retrievedAt)
      )
        return { ...saved.result, cached: true }
      if (pending.has(symbol)) return { ...(await pending.get(symbol)), cached: true }
      const request = (async () => {
        const quote = suppliedQuote?.symbol === symbol ? suppliedQuote : await client.quote(symbol)
        const { data, issues } = await client.research(symbol)
        const result = analyseResearch({ quote, data, issues, now })
        cache.set(symbol, { result, expires: now() + ttlMs })
        if (cache.size > maxEntries) cache.delete(cache.keys().next().value)
        return result
      })()
      pending.set(symbol, request)
      try {
        return { ...(await request), cached: false }
      } finally {
        pending.delete(symbol)
      }
    },
  }
}
