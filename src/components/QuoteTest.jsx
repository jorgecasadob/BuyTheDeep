import { useState } from 'react'
import QuotePanel from './QuotePanel.jsx'

export default function QuoteTest({ onQuote, onFailure }) {
  const [symbol, setSymbol] = useState('AAPL')
  const [quote, setQuote] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const ticker = symbol.trim().toUpperCase()
    if (!ticker) return
    setBusy(true)
    setError('')
    setQuote(null)
    try {
      const response = await fetch(`/api/quote?symbol=${encodeURIComponent(ticker)}`)
      const result = await response.json()
      if (!response.ok) throw new Error(result.message || 'Quote request failed.')
      if (result.symbol !== ticker || typeof result.price !== 'number') throw new Error('Invalid quote response.')
      setQuote(result)
      onQuote(result)
    } catch (err) {
      const message = err instanceof SyntaxError
        ? 'The BUY server returned an invalid response. Check that the backend is running.'
        : err.message === 'Failed to fetch'
          ? 'Could not reach the BUY server. Restart the development server.'
          : err.message
      setError(message || 'Unable to retrieve quote.')
      onFailure()
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="results-title" className="rounded-xl border border-neutral-800 bg-[#101112]">
      <div className="border-b border-neutral-800 px-5 py-4">
        <h2 id="results-title" className="font-semibold">Market data test</h2>
        <p className="mt-1 text-xs text-neutral-400">Retrieve a quote from the provider. The full scanner is not enabled yet.</p>
      </div>
      <div className="space-y-5 p-5">
        <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
          <div className="min-w-[7rem] flex-1">
            <label htmlFor="ticker" className="mb-1.5 block text-xs text-neutral-400">Ticker</label>
            <input id="ticker" name="symbol" value={symbol} onChange={event => setSymbol(event.target.value.toUpperCase())}
              required maxLength={15} autoCapitalize="characters" autoComplete="off" spellCheck={false}
              className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2.5 text-sm font-semibold text-neutral-100 outline-none focus:border-emerald-400" />
          </div>
          <button type="submit" disabled={busy || !symbol.trim()}
            className="rounded-lg bg-emerald-400 px-4 py-2.5 text-sm font-bold text-neutral-950 transition hover:bg-emerald-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 disabled:cursor-not-allowed disabled:opacity-50">
            {busy ? 'Retrieving…' : 'Get quote'}
          </button>
        </form>
        {error && <div role="alert" className="rounded-lg border border-rose-900 bg-rose-950/30 p-3 text-sm text-rose-200">{error}</div>}
        {quote && <QuotePanel quote={quote} />}
        {!quote && !error && !busy && <p className="py-8 text-center text-sm text-neutral-400">Enter a US stock ticker to test the connection.</p>}
        {busy && <p role="status" className="py-8 text-center text-sm text-neutral-400">Requesting market data…</p>}
      </div>
    </section>
  )
}
