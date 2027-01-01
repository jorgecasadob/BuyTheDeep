import { useState } from 'react'
import { getAuthClient } from '../lib/auth-client.js'
import { useLanguage } from '../lib/language-context.js'

// The timeframe is the member's research intent, never a forecast from price history.
export default function ResearchIdeas({ rows, busy, queue, setQueue, horizons }) {
  const es = useLanguage().language === 'es'
  const [ticker, setTicker] = useState('')
  const [period, setPeriod] = useState('')
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const symbol = ticker.trim().toUpperCase()
  const row = rows.find((item) => item.symbol === symbol)
  const eligible =
    row?.quote?.dataType === 'archive' &&
    ['shortlisted', 'analysed'].includes(row.status) &&
    row.analysis?.score.state !== 'fails-gates'
  const existing = queue?.ideas.some((item) => item.symbol === symbol)
  async function request(action, stock = null, horizon = null) {
    if (pending) return
    setPending(true)
    setMessage('')
    try {
      const client = await getAuthClient()
      const { data, error } = await client.rpc('research_ideas', {
        action,
        symbol: stock,
        timeframe: horizon,
      })
      if (error || !Array.isArray(data?.ideas)) throw new Error()
      setQueue(data)
      if (action === 'submit') {
        setTicker('')
        setPeriod('')
        setMessage(es ? 'Propuesta guardada para revisión.' : 'Saved for private review.')
      }
    } catch {
      setMessage(
        es
          ? 'No se pudo confirmar la operación. Actualiza la lista.'
          : 'Could not confirm the request. Refresh the list.',
      )
    } finally {
      setPending(false)
    }
  }
  const button = 'glass-secondary min-h-11 px-4 text-sm disabled:opacity-50'
  return (
    <details
      className="rounded-xl border border-brand-line bg-brand-panel p-4 text-sm"
      onToggle={(event) => {
        if (event.currentTarget.open && !queue) request('list')
      }}
    >
      <summary className="cursor-pointer font-semibold text-brand-emerald-soft">
        {es ? 'Propuestas privadas de investigación' : 'Private research ideas'}
      </summary>
      <p className="mt-3 text-neutral-300">
        {es
          ? 'Propón una empresa de la muestra del 20 de diciembre de 2024. Solo tú y el revisor veréis tu propuesta. El plazo expresa tu intención. No se publica ni se añade a la cartera.'
          : 'Suggest a stock from the 20 December 2024 sample. Only you and the reviewer see your idea. The horizon is your research plan. Nothing is published or added to the portfolio.'}
      </p>
      {queue && !queue.manager && (
        <form
          className="mt-3 space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (eligible && period && !existing && !busy) request('submit', symbol, period)
          }}
        >
          <div className="flex flex-wrap items-end gap-3">
            <label className="grid gap-1">
              {es ? 'Símbolo' : 'Ticker symbol'}
              <input
                className="min-h-11 w-36 rounded-xl bg-brand-base px-3 text-base uppercase"
                value={ticker}
                maxLength={10}
                placeholder="AMD"
                onChange={(event) => {
                  setTicker(event.target.value)
                  setMessage('')
                }}
              />
            </label>
            <label className="grid gap-1 min-w-0">
              {es ? 'Horizonte propuesto' : 'Proposed horizon'}
              <select
                className="min-h-11 w-full min-w-0 rounded-xl bg-brand-base px-3 text-base"
                value={period}
                onChange={(event) => setPeriod(event.target.value)}
              >
                <option value="">{es ? 'Elige un plazo' : 'Choose a horizon'}</option>
                {Object.entries(horizons).map(([key, title]) => (
                  <option key={key} value={key}>
                    {title}
                  </option>
                ))}
              </select>
            </label>
            <button
              className={button}
              disabled={pending || busy || !eligible || existing || !period}
            >
              {es ? 'Proponer' : 'Submit idea'}
            </button>
          </div>
          <p role="status">
            {busy
              ? es
                ? 'Analizando…'
                : 'Scanning…'
              : !symbol
                ? null
                : existing
                  ? es
                    ? 'Ya has propuesto este símbolo.'
                    : 'Already submitted.'
                  : !row
                    ? es
                      ? 'Símbolo fuera de la muestra.'
                      : 'Ticker outside this sample.'
                    : !eligible
                      ? es
                        ? 'No supera los filtros o faltan datos. Se exigen 10.000 millones de USD y una caída del 15 %.'
                        : 'Failed or unverifiable screen. Requires $10B market cap and a 15% drop.'
                      : es
                        ? 'Supera los filtros iniciales. Falta verificar los fundamentales.'
                        : 'Initial filters passed. Fundamentals still need verification.'}
          </p>
        </form>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        {queue && (
          <strong>
            {queue.manager
              ? es
                ? 'Pendientes de revisión'
                : 'Pending review'
              : es
                ? 'Mis propuestas'
                : 'My ideas'}
          </strong>
        )}
        <button className={button} disabled={pending} onClick={() => request('list')}>
          {es ? 'Actualizar propuestas' : 'Refresh ideas'}
        </button>
      </div>
      <p role="status">{pending ? (es ? 'Cargando…' : 'Loading…') : message}</p>
      {queue && !queue.ideas.length && <p>{es ? 'Sin propuestas.' : 'No ideas yet.'}</p>}
      {queue?.ideas.map((item) => (
        <div
          key={item.symbol + item.horizon}
          className="flex flex-wrap items-center gap-3 border-t border-brand-line py-2"
        >
          <strong>{item.symbol}</strong>
          <span>{horizons[item.horizon]}</span>
          {queue.manager ? (
            <>
              <span>× {item.count}</span>
              <button
                className={button}
                disabled={pending}
                onClick={() => request('review', item.symbol, item.horizon)}
              >
                {es ? 'Marcar como revisada' : 'Mark reviewed'}
              </button>
            </>
          ) : item.reviewed ? (
            es ? (
              'Revisada'
            ) : (
              'Reviewed'
            )
          ) : es ? (
            'Pendiente'
          ) : (
            'Pending'
          )}
        </div>
      ))}
    </details>
  )
}
