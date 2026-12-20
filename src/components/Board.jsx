import { useEffect, useState } from 'react'
import { getAuthClient } from '../lib/auth-client.js'
import { useLanguage } from '../lib/language-context.js'

// PostgreSQL verifies the caller on each request. No owner key lives in the client.
export default function Board() {
  const { language, locale } = useLanguage()
  const es = language === 'es'
  const [board, setBoard] = useState(null)
  const [attempt, reload] = useState(0)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState(null)
  useEffect(() => {
    let active = true
    async function read() {
      try {
        const client = await getAuthClient()
        const { data, error } = await client.rpc('caroni_board')
        if (error || !Array.isArray(data?.positions)) throw new Error()
        if (active) setBoard(data)
      } catch {
        if (active) setFailed(true)
      }
    }
    read()
    return () => {
      active = false
    }
  }, [attempt])
  function refresh() {
    setPending(null)
    setBoard(null)
    setFailed(false)
    reload((n) => n + 1)
  }
  async function change(row) {
    setBusy(true)
    try {
      const client = await getAuthClient()
      const { error } = await client.rpc('caroni_publish', {
        position_id: row.id,
        visible: !row.published,
      })
      if (error) throw new Error()
      refresh()
    } catch {
      setFailed(true)
      setBoard(null)
      setPending(null)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="mt-5 space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <p className="text-sm text-neutral-300">
          {es
            ? 'Selección manual de operaciones propias. Puede haber conflictos de interés. No es una recomendación ni se copian órdenes.'
            : 'Selected positions we hold. We have a financial interest in these assets. No advice or automatic copying.'}
        </p>
        <button className="glass-secondary p-3 text-sm" disabled={busy} onClick={refresh}>
          {es ? 'Actualizar cartera' : 'Refresh holdings'}
        </button>
      </div>
      {failed ? (
        <p role="alert">
          {es
            ? 'Cartera no disponible. Comprueba el acceso y vuelve a intentarlo.'
            : 'Holdings unavailable. Check access and retry.'}
        </p>
      ) : !board ? (
        <p>{es ? 'Cargando…' : 'Loading…'}</p>
      ) : (
        <>
          {board.manager && (
            <p className="text-sm text-brand-emerald-soft">
              {es
                ? 'Vista privada · Elige posiciones reales abiertas de tu registro. Solo se comparten el símbolo y las fechas de apertura y publicación. Al cerrar se retiran.'
                : 'Private editor · Choose actual open trades from your log. Only the ticker, opening date and publication date are shared. Closing removes the listing.'}
            </p>
          )}
          {!board.positions.length && (
            <p>{es ? 'No hay posiciones para mostrar.' : 'No positions to display.'}</p>
          )}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {board.positions.map((row, i) => (
              <article
                key={row.id ?? i}
                className="rounded-2xl border border-brand-line bg-brand-panel p-5 space-y-3 break-words"
              >
                <h2 className="font-bold text-xl">{row.symbol}</h2>
                <p className="text-sm">
                  {es ? 'Apertura' : 'Opened'} ·{' '}
                  {new Date(row.opened + 'T00:00:00').toLocaleDateString(locale)}
                </p>
                <p className="text-sm text-brand-muted">
                  {row.published
                    ? (es ? 'Publicada' : 'Published') +
                      ' · ' +
                      new Date(row.published).toLocaleDateString(locale)
                    : es
                      ? 'Privada'
                      : 'Private'}
                </p>
                {board.manager &&
                  (pending === row.id ? (
                    <div className="space-y-2">
                      <p>
                        {es
                          ? '¿Compartir con los miembros de la beta?'
                          : 'Share with beta members?'}
                      </p>
                      <button
                        className="glass-primary p-3"
                        disabled={busy}
                        onClick={() => change(row)}
                      >
                        {es ? 'Confirmar' : 'Confirm'}
                      </button>
                      <button
                        className="glass-secondary p-3"
                        disabled={busy}
                        onClick={() => setPending(null)}
                      >
                        {es ? 'Cancelar' : 'Cancel'}
                      </button>
                    </div>
                  ) : (
                    <button
                      className="glass-secondary p-3"
                      disabled={busy}
                      onClick={() => (row.published ? change(row) : setPending(row.id))}
                    >
                      {row.published ? (es ? 'Retirar' : 'Withdraw') : es ? 'Publicar' : 'Publish'}
                    </button>
                  ))}
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  )
}
