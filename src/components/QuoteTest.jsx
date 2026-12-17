/**
 * Single-stock research form
 *
 * Accepts a ticker and calls either the quote or detailed analysis endpoint. Returns the result
 * to the dashboard and offers a journal shortcut.
 */

import { useLanguage } from '../lib/language-context.js'
import { apiFetch } from '../lib/auth-client.js'
import { useState } from 'react'
import QuotePanel from './QuotePanel.jsx'

export default function QuoteTest({
  initialSymbol = 'AAPL',
  demo = false,
  onQuote,
  onFailure,
  onAnalysis,
  onLogPosition,
  onClearAnalysis,
}) {
  const { t, errorText } = useLanguage()
  const [symbol, setSymbol] = useState(initialSymbol)
  const [quote, setQuote] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [mode, setMode] = useState('quote')

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const ticker = symbol.trim().toUpperCase()
    if (!ticker) return
    const action = event.nativeEvent.submitter?.value === 'analyse' ? 'analyse' : 'quote'
    setMode(action)
    setBusy(true)
    onClearAnalysis()
    setError('')
    setQuote(null)
    try {
      const response = await apiFetch(`/api/${action}?symbol=${encodeURIComponent(ticker)}`)
      const result = await response.json()
      if (!response.ok) throw new Error(result.message || 'Quote request failed.')
      const resultQuote = action === 'analyse' ? result.quote : result
      if (resultQuote?.symbol !== ticker || typeof resultQuote.price !== 'number')
        throw new Error('Invalid quote response.')
      setQuote(resultQuote)
      onQuote(resultQuote)
      if (action === 'analyse') onAnalysis(result)
    } catch (err) {
      const message =
        err instanceof SyntaxError
          ? 'The Buy the Deep server returned an invalid response. Check that the backend is running.'
          : err.message === 'Failed to fetch'
            ? 'Could not reach the Buy the Deep server. Please try again.'
            : err.message
      setError(message || 'Unable to retrieve quote.')
      onFailure()
    } finally {
      setBusy(false)
    }
  }

  return (
    <section
      aria-labelledby="results-title"
      className="rounded-xl border border-brand-line bg-brand-panel"
    >
      <div className="border-b border-brand-line px-5 py-4">
        <h2 id="results-title" className="font-semibold">
          {t('Stock research')}
        </h2>
        <p className="mt-1 text-xs text-neutral-400">
          {t('Check a quote or analyse the fundamentals of one company.')}
        </p>
      </div>
      <div className="space-y-5 p-5">
        <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
          <div className="min-w-[7rem] flex-1">
            <label htmlFor="ticker" className="mb-1.5 block text-xs text-neutral-400">
              {t('Ticker')}
            </label>
            <input
              id="ticker"
              name="symbol"
              value={symbol}
              onChange={(event) => setSymbol(event.target.value.toUpperCase())}
              required
              maxLength={15}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2.5 text-sm font-semibold text-neutral-100 outline-none focus:border-brand-emerald-soft"
            />
          </div>
          <button
            type="submit"
            value="quote"
            disabled={busy || !symbol.trim()}
            className="glass-primary min-h-11 px-4 py-2.5 text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-emerald-soft disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy && mode === 'quote' ? t('Retrieving…') : t('Get quote')}
          </button>
          <button
            type="submit"
            value="analyse"
            disabled={busy || !symbol.trim()}
            className="glass-secondary min-h-11 px-4 py-2.5 text-sm font-bold text-brand-gold-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-emerald-soft disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy && mode === 'analyse' ? t('Analysing…') : t('Analyse stock')}
          </button>
        </form>
        {error && (
          <div
            role="alert"
            className="rounded-lg border border-rose-900 bg-rose-950/30 p-3 text-sm text-rose-200"
          >
            {errorText(error)}
          </div>
        )}
        {quote && (
          <>
            <QuotePanel quote={quote} />
            {mode === 'quote' && (
              <button
                type="button"
                className="min-h-11 glass-secondary px-4 py-2 text-sm font-semibold text-brand-gold-soft"
                onClick={() => onLogPosition(quote)}
              >
                {t('Log position')}
              </button>
            )}
          </>
        )}
        {!quote && !error && !busy && (
          <p className="py-8 text-center text-sm text-neutral-400">
            {demo
              ? t('Enter a fictional symbol from DEMO01 through DEMO24 to test the research tools.')
              : t(
                  'Enter a US stock ticker to retrieve market data or examine company fundamentals.',
                )}
          </p>
        )}
        {busy && (
          <p role="status" className="py-8 text-center text-sm text-neutral-400">
            {mode === 'analyse'
              ? t('Retrieving daily history and financial statements…')
              : t('Requesting market data…')}
          </p>
        )}
      </div>
    </section>
  )
}
