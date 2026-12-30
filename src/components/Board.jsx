import CompanyExit from './CompanyExit.jsx'
import CaroniGrowth from './CaroniGrowth.jsx'
import CaroniHistory, { HistoryProvider } from './CaroniHistory.jsx'
import { useEffect, useState } from 'react'
import { getAuthClient } from '../lib/auth-client.js'
import { useLanguage } from '../lib/language-context.js'

// Compare each limit independently with the unrounded average cost.
function ExitPlan({ plan, es, locale }) {
  const dollars = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'USD',
    currencyDisplay: 'narrowSymbol',
  })
  const gain = new Intl.NumberFormat(locale, {
    style: 'percent',
    signDisplay: 'exceptZero',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  return (
    <div className="space-y-3">
      <p className="font-semibold">{plan.name}</p>
      <dl className="space-y-2 text-sm tabular-nums">
        <div className="flex flex-wrap justify-between gap-2">
          <dt>{es ? 'Coste medio' : 'Average cost'} (USD)</dt>
          <dd>{dollars.format(plan.average)}</dd>
        </div>
        {plan.limits.map((price, index) => (
          <div
            key={index}
            className="flex flex-wrap justify-between gap-2 border-t border-brand-line pt-2"
          >
            <dt>
              {es ? 'Salida' : 'Exit'} {index + 1}
            </dt>
            <dd className="font-semibold">
              {dollars.format(price)} · {gain.format(price / plan.average - 1)}
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-brand-muted">
        {es
          ? 'Límites previstos. Variación bruta antes de comisiones y cambio de divisa.'
          : 'Planned sell limits. Gross price change before fees and FX.'}
      </p>
      {!plan.shared && <p className="text-xs">{es ? 'Plan privado' : 'Private exit plan'}</p>}
    </div>
  )
}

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
  const percent = (value) =>
    '+' + Number(value).toLocaleString(locale, { maximumFractionDigits: 4 }) + '%'
  async function change(row, shareTarget = false) {
    setBusy(true)
    try {
      const client = await getAuthClient()
      const { error } = await (row.plan
        ? client.rpc('caroni_share_exits', {
            position_id: row.id,
            visible: shareTarget,
          })
        : shareTarget
          ? client.rpc('caroni_publish_target', {
              position_id: row.id,
              expected_target: row.private_target,
            })
          : client.rpc('caroni_publish', {
              position_id: row.id,
              visible: !row.published,
            }))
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
            ? 'Posiciones reales declaradas por Caroni Trading. Actualización manual, sin conexión al bróker. Puede haber conflictos de interés. No es una recomendación ni se copian órdenes.'
            : 'Real positions reported by Caroni Trading. We update these manually without a broker feed. We have a financial interest in these assets. No advice or automatic copying.'}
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
        <HistoryProvider key={attempt}>
          {(history) => (
            <>
              {board.manager && <CaroniGrowth history={history} />}
              {board.manager && (
                <p className="text-sm text-brand-emerald-soft">
                  {es
                    ? 'Dejar de publicar solo oculta la posición. Registra aquí las ventas de la empresa y usa el diario para las personales.'
                    : 'Unpublish hides a holding without recording a sale. Record company sales here and personal trades in your trading log.'}
                </p>
              )}
              {!board.positions.length && (
                <p>
                  {board.manager
                    ? es
                      ? 'No hay operaciones reales abiertas en este registro. Actualizar solo vuelve a leer los datos guardados.'
                      : 'No open Actual trades in this journal. Refresh only reloads saved holdings.'
                    : es
                      ? 'No hay posiciones abiertas publicadas para esta cuenta.'
                      : 'No open holdings have been shared with this account.'}
                </p>
              )}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {board.positions.map((row, i) => (
                  <article
                    key={row.id ?? i}
                    className="rounded-2xl border border-brand-line bg-brand-panel p-5 flex flex-col gap-3 break-words"
                  >
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <h2 className="font-bold text-xl">{row.symbol}</h2>
                      <span className="text-sm font-semibold text-brand-emerald-soft">
                        {es ? 'Abierta' : 'Open'}
                      </span>
                    </div>
                    {row.plan && <ExitPlan plan={row.plan} es={es} locale={locale} />}
                    {!row.plan && row.target_pct != null && (
                      <p className="font-semibold">
                        {es ? 'Objetivo' : 'Target'} · {percent(row.target_pct)}
                      </p>
                    )}
                    <p className="text-sm">
                      {row.before || !row.opened
                        ? es
                          ? 'Fecha exacta pendiente'
                          : 'Exact opening date unknown'
                        : es
                          ? 'Apertura'
                          : 'Opened'}
                      {row.before && (es ? ' · Abierta antes del ' : ' · Open before ')}
                      {!row.before && row.opened && ' · '}
                      {(row.before || row.opened) &&
                        new Date((row.before || row.opened) + 'T00:00:00').toLocaleDateString(
                          locale,
                          { dateStyle: 'medium' },
                        )}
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
                    {board.manager && (
                      <div className="mt-auto grid gap-2 border-t border-brand-line pt-3">
                        {pending === row.id ? (
                          <div className="grid gap-2">
                            <p>
                              {es
                                ? '¿Compartir con los miembros de la beta?'
                                : 'Share with beta members?'}
                            </p>
                            {row.plan && (
                              <button
                                className="glass-primary"
                                disabled={busy}
                                onClick={() => change(row, true)}
                              >
                                {es ? 'Publicar coste y salidas' : 'Publish cost and exits'}
                              </button>
                            )}
                            {!row.plan && row.private_target != null && (
                              <button
                                className="glass-primary"
                                disabled={busy}
                                onClick={() => change(row, true)}
                              >
                                {es ? 'Publicar con objetivo de ' : 'Publish with target '}
                                {percent(row.private_target)}
                              </button>
                            )}
                            {!row.plan && !row.published && (
                              <button
                                className="glass-secondary"
                                disabled={busy}
                                onClick={() => change(row)}
                              >
                                {row.private_target != null
                                  ? es
                                    ? 'Publicar sin objetivo'
                                    : 'Publish without target'
                                  : es
                                    ? 'Confirmar'
                                    : 'Confirm'}
                              </button>
                            )}
                            <button
                              className="glass-secondary"
                              disabled={busy}
                              onClick={() => setPending(null)}
                            >
                              {es ? 'Cancelar' : 'Cancel'}
                            </button>
                          </div>
                        ) : (
                          <div className="grid gap-2">
                            {row.published &&
                              (row.plan
                                ? !row.plan.shared
                                : row.target_pct == null && row.private_target != null) && (
                                <button
                                  className="glass-secondary"
                                  disabled={busy}
                                  onClick={() => setPending(row.id)}
                                >
                                  {row.plan
                                    ? es
                                      ? 'Compartir salidas'
                                      : 'Share exits'
                                    : es
                                      ? 'Compartir objetivo'
                                      : 'Share target'}
                                </button>
                              )}
                            <button
                              className="glass-secondary"
                              disabled={busy}
                              onClick={() => (row.published ? change(row) : setPending(row.id))}
                            >
                              {row.published
                                ? es
                                  ? 'Dejar de publicar'
                                  : 'Unpublish'
                                : es
                                  ? 'Publicar'
                                  : 'Publish'}
                            </button>
                          </div>
                        )}
                        {row.company && pending !== row.id && (
                          <CompanyExit
                            row={row}
                            es={es}
                            busy={busy}
                            setBusy={setBusy}
                            refresh={refresh}
                          />
                        )}
                      </div>
                    )}
                  </article>
                ))}
              </div>
              <CaroniHistory history={history} manager={board.manager} />
            </>
          )}
        </HistoryProvider>
      )}
    </section>
  )
}
