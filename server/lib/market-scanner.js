/**
 * Shared market scanner service
 *
 * Coordinates a single scan per server, reuses results and tracks progress and budget limits. The
 * detailed analysis is delegated to the research service.
 */

import { ProviderError } from './fmp.js'
import { scanWatchlist, sortedResults } from '../../src/lib/scanner.js'
import { UNIVERSE, SCAN_SETTINGS } from './universe.js'

const DAY = 24 * 60 * 60_000
export function createMarketScanner({
  client,
  research,
  store,
  budget,
  now = Date.now,
  universe = UNIVERSE,
  settings = SCAN_SETTINGS,
}) {
  const idle = {
    stage: 'idle',
    rows: [],
    completedQuotes: 0,
    completedAnalyses: 0,
    plannedAnalyses: 0,
    stopReason: '',
    startedAt: null,
    finishedAt: null,
  }
  let state = idle
  let pending = null
  const saved = store?.read()
  if (
    saved?.finishedAt &&
    Array.isArray(saved.rows) &&
    ['complete', 'stopped'].includes(saved.stage)
  )
    state = saved
  const snapshot = () => ({
    ...state,
    rows: sortedResults(state.rows),
    universeSize: universe.length,
    settings,
    budget: budget?.status() ?? null,
    nextScanAt: state.finishedAt ? new Date(Date.parse(state.startedAt) + DAY).toISOString() : null,
  })
  // Reuse recent results or start one new shared scan, rather than one scan per user.
  function start() {
    if (pending || (state.finishedAt && now() - Date.parse(state.startedAt) < DAY))
      return snapshot()
    if (!client.configured)
      throw new ProviderError(503, 'NOT_CONFIGURED', 'Add the FMP API key and restart BUY.')
    const startedAt = new Date(now()).toISOString()
    const quotes = new Map()
    const update = (progress) => {
      state = { ...progress, startedAt, finishedAt: null }
    }
    // A single shared server scan, not one scan per browser/session.
    pending = scanWatchlist({
      symbols: universe,
      ...settings,
      maxSymbols: universe.length,
      maxDetailed: settings.maxAnalyses,
      request: async (endpoint, symbol) => {
        if (endpoint === 'quote') {
          const quote = await client.scanQuote(symbol)
          quotes.set(symbol, quote)
          return quote
        }
        return research.analyse(symbol, { quote: quotes.get(symbol) })
      },
      onProgress: update,
    })
      .then((result) => {
        state = { ...result, startedAt, finishedAt: new Date(now()).toISOString() }
        store?.write(state)
      })
      .catch(() => {
        state = {
          ...state,
          stage: 'stopped',
          stopReason: 'The scanner stopped unexpectedly. Results may be incomplete.',
          startedAt,
          finishedAt: new Date(now()).toISOString(),
        }
      })
      .finally(() => {
        pending = null
      })
    return snapshot()
  }
  return { start, snapshot }
}
