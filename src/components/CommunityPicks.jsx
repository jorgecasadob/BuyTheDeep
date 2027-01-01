/**
 * Community picks — an optional monthly swing-trade poll, separate from private ideas and trades.
 * The RPC returns the member's own likes and thresholded aggregate counts only.
 */
import { useEffect, useRef, useState } from 'react'
import { getAuthClient } from '../lib/auth-client.js'
import { useLanguage } from '../lib/language-context.js'

const LIMIT = 3

async function loadPicks(action, symbol = null, period = null) {
  const client = await getAuthClient()
  const { data, error } = await client.rpc('community_picks', {
    action,
    symbol,
    expected_period: period,
  })
  if (
    error ||
    !/^\d{4}-\d{2}$/.test(data?.period) ||
    !Array.isArray(data.myLikes) ||
    !Array.isArray(data.leaders)
  ) {
    throw new Error('Community picks unavailable')
  }
  return data
}

export default function CommunityPicks({ candidates, busy }) {
  const { language, locale } = useLanguage()
  const es = language === 'es'
  const [picks, setPicks] = useState(null)
  const [pending, setPending] = useState(true)
  const [error, setError] = useState(false)
  const locked = useRef(false)

  useEffect(() => {
    let active = true
    loadPicks('list')
      .then((data) => {
        if (active) setPicks(data)
      })
      .catch(() => {
        if (active) setError(true)
      })
      .finally(() => {
        if (active) setPending(false)
      })
    return () => {
      active = false
    }
  }, [])

  async function request(action, symbol = null) {
    if (pending || locked.current) return
    locked.current = true
    setPending(true)
    setError(false)
    try {
      setPicks(await loadPicks(action, symbol, picks?.period))
    } catch {
      // Do not display an optimistic vote if permission or period validation failed.
      setError(true)
    } finally {
      locked.current = false
      setPending(false)
    }
  }

  const likes = picks?.myLikes ?? []
  const choices = [...new Set([...candidates.map((row) => row.symbol), ...likes])]
  const month = picks
    ? new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
        new Date(picks.period + '-01T00:00:00Z'),
      )
    : null
  return (
    <section
      aria-labelledby="community-picks-title"
      className="rounded-xl border border-brand-line bg-brand-panel p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="community-picks-title" className="text-xl font-semibold">
          {es ? 'Favoritas de la comunidad' : 'Community picks'}
        </h2>
        {month && (
          <span className="text-sm text-brand-muted">
            {es ? 'Periodo de votación: ' : 'Voting period: '}
            {month}
          </span>
        )}
      </div>
      <p className="mt-2 text-sm text-neutral-300">
        {es
          ? '¿Qué acciones de nuestro Top 10 o Top 20 histórico habrías elegido para hacer swing trading? Elige hasta tres.'
          : 'Which of the stocks in our historical Top 10 or Top 20 would you have chosen for a swing trade? Choose up to three.'}
      </p>
      <p role="note" className="mt-2 text-xs font-medium text-brand-muted">
        {es
          ? 'Ejercicio con precios del 20 de diciembre de 2024, no una encuesta sobre cotizaciones actuales.'
          : 'Practice using prices from 20 December 2024, not a poll about current prices.'}
      </p>
      <p className="mt-2 text-xs text-brand-muted">
        {es
          ? 'Participación voluntaria. Los miembros invitados ven solo los totales de empresas con al menos tres votos; no nombres, carteras ni operaciones.'
          : 'Voting is optional. Invited members see only stock totals with at least three votes; never names, portfolios or trades.'}
      </p>
      {picks && (
        <>
          <p className="mt-4 text-sm font-semibold">
            {es ? 'Mis votos' : 'My likes'} · {likes.length}/{LIMIT}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {choices.map((symbol) => {
              const selected = likes.includes(symbol)
              const label = es
                ? selected
                  ? 'Quitar voto a ' + symbol
                  : 'Votar por ' + symbol
                : selected
                  ? 'Remove like for ' + symbol
                  : 'Like ' + symbol
              return (
                <button
                  key={symbol}
                  type="button"
                  aria-label={label}
                  aria-pressed={selected}
                  disabled={pending || error || (!selected && (busy || likes.length >= LIMIT))}
                  onClick={() => request(selected ? 'unlike' : 'like', symbol)}
                  className="glass-segment border border-brand-line px-3 py-2 text-sm font-semibold"
                >
                  {selected ? '♥ ' : '♡ '}
                  {symbol}
                </button>
              )
            })}
          </div>
          <h3 className="mt-4 text-sm font-semibold">
            {es ? 'Más votadas' : 'Most liked'}
          </h3>
          {picks.leaders.length ? (
            <ul className="mt-2 space-y-1 text-sm">
              {picks.leaders.map(({ symbol, count }) => (
                <li key={symbol} className="flex items-center justify-between gap-3">
                  <strong>{symbol}</strong>
                  <span className="text-neutral-300">{count} {es ? 'votos' : 'likes'}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-brand-muted">
              {es
                ? 'Los resultados aparecen cuando una empresa recibe al menos tres votos.'
                : 'Results appear once a stock receives at least three votes.'}
            </p>
          )}
          <p className="mt-2 text-xs text-brand-muted">
            {es ? 'Popularidad, no señal de compra.' : 'Popularity, not a buy signal.'}
          </p>
        </>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="text-xs text-neutral-400">
          {pending
            ? es
              ? 'Actualizando…'
              : 'Updating…'
            : error
              ? es
                ? 'Votación no disponible. Actualiza para volver a intentar.'
                : 'Voting unavailable. Refresh to try again.'
              : null}
        </p>
        <button
          type="button"
          className="glass-secondary px-3 py-2 text-xs"
          disabled={pending}
          onClick={() => request('list')}
        >
          {es ? 'Actualizar votos' : 'Refresh votes'}
        </button>
      </div>
    </section>
  )
}
