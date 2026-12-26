import { useEffect, useState } from 'react'
import { getAuthClient } from '../lib/auth-client.js'
import { useLanguage } from '../lib/language-context.js'

export function HistoryProvider({ children }) {
  const [history, setHistory] = useState(null)
  useEffect(() => {
    let active = true
    async function read() {
      try {
        const client = await getAuthClient()
        const { data, error } = await client.rpc('caroni_history')
        if (error || !Array.isArray(data?.rows)) throw new Error()
        if (active)
          setHistory({
            ...data,
            rows: data.rows.filter((row) => row.opened && Number.isFinite(row.pct)),
          })
      } catch {
        if (active) setHistory(false)
      }
    }
    read()
    return () => {
      active = false
    }
  }, [])
  return children(history)
}
export default function CaroniHistory({ history }) {
  const { language, locale } = useLanguage()
  const es = language === 'es'
  const [filter, setFilter] = useState('')
  if (history === false)
    return (
      <p role="status" className="text-sm text-brand-muted">
        {es
          ? 'Historial no disponible. Actualiza la cartera para reintentar.'
          : 'History unavailable. Refresh holdings to retry.'}
      </p>
    )
  if (!history) return <p role="status">{es ? 'Cargando historial…' : 'Loading history…'}</p>
  if (!history.rows.length)
    return (
      <p className="text-sm text-brand-muted">
        {es ? 'Aún no se han publicado cierres.' : 'No closed positions published yet.'}
      </p>
    )
  const date = (day, options = { year: 'numeric', month: 'short', day: 'numeric' }) =>
    new Date(day + 'T00:00:00Z').toLocaleDateString(locale, {
      ...options,
      timeZone: 'UTC',
    })
  const fmt = new Intl.NumberFormat(locale, {
    style: 'percent',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    signDisplay: 'exceptZero',
  })
  const pct = (n) => (Number.isFinite(n) ? fmt.format(n / 100) : '—')
  // Six calendar months, including the last (possibly partial) statement month.
  const [year, month] = history.through.split('-').map(Number)
  const cutoff = new Date(Date.UTC(year, month - 6, 1)).toISOString().slice(0, 10)
  const start = history.from > cutoff ? history.from : cutoff
  const recent = history.rows.filter((row) => row.closed >= start && row.closed <= history.through)
  const months = [...new Set(recent.map((r) => r.closed.slice(0, 7)))].sort().reverse()
  const rows = recent.filter((r) => !filter || r.closed.startsWith(filter))
  const [yy, mm] = filter.split('-').map(Number)
  const monthEnd = filter && new Date(Date.UTC(yy, mm, 0)).toISOString().slice(0, 10)
  const from = filter && filter + '-01' > start ? filter + '-01' : start
  const through = monthEnd && monthEnd < history.through ? monthEnd : history.through
  const measured = history.rows.filter((r) => Number.isFinite(r.pct))
  const average = measured.length
    ? measured.reduce((sum, r) => sum + r.pct, 0) / measured.length
    : null
  const wins = measured.filter((r) => r.pct > 0).length
  return (
    <section
      aria-labelledby="caroni-history"
      className="rounded-2xl border border-brand-line bg-brand-panel p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold" id="caroni-history">
            {es ? 'Historial de Caroni Trading' : 'Caroni Trading history'}
          </h2>
          <p className="mt-1 text-xs text-brand-muted">
            Trading 212 Invest · {date(history.from)} – {date(history.through)}
          </p>
        </div>
        <label className="text-xs text-brand-muted">
          {es ? 'Mes de cierre' : 'Closing month'}
          <select
            className="mt-1 block min-h-11 rounded-xl border border-brand-line bg-brand-base pl-3 pr-10 text-sm text-neutral-100"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          >
            <option value="">{es ? 'Últimos 6 meses' : 'Last 6 months'}</option>
            {months.map((m) => (
              <option key={m} value={m}>
                {date(m + '-01', { month: 'long', year: 'numeric' })}
              </option>
            ))}
          </select>
        </label>
      </div>
      <h3 className="mt-4 text-sm font-semibold">
        {es ? 'Estadísticas históricas' : 'All-time statistics'}
      </h3>
      <dl className="my-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          [es ? 'Cierres' : 'Closed positions', history.rows.length],
          [es ? 'Calculados' : 'Calculated returns', measured.length],
          [es ? 'Rentables (calculados)' : 'Profitable (calculated)', wins],
          [es ? 'Media estimada' : 'Est. average return', pct(average)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-brand-line bg-brand-base p-3">
            <dt className="text-xs text-brand-muted">{label}</dt>
            <dd className="mt-1 text-xl font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <details className="my-3 text-xs leading-relaxed text-brand-muted">
        <summary className="cursor-pointer py-2 font-semibold">
          {es ? 'Cómo calculamos la media' : 'How we calculate the average'}
        </summary>
        {es
          ? 'Estimamos cada rendimiento dividiendo el precio medio de venta por el de compra en GBP y restando uno. Ponderamos los precios por cantidad de acciones. Usamos los importes netos del extracto, sin dividendos. En este período tratamos las compras inferiores a 25 £ como seguimiento. Algunas ventas incluyen esas fracciones. Cada operación pesa igual. Solo se muestran operaciones con fecha de entrada y rentabilidad calculada. La tarjeta superior usa los últimos 21 cierres calculados. Las estadísticas incluyen todos los cierres calculados. El filtro mensual solo cambia la lista. La media no mide la rentabilidad total de la cartera ni predice resultados futuros.'
          : 'We divide the average exit price by the average entry price in GBP and subtract one. Prices are weighted by shares and use net statement amounts, excluding dividends. For this period we treated purchases below £25 as trackers. Some exits include those fractions. Each completed swing with a return counts equally. Only trades with a known entry date and a calculated return appear here. The top card uses the latest 21 calculated exits. The history statistics include all calculated exits. The month filter changes only the list. This average does not measure total portfolio performance or predict future returns.'}
      </details>
      <h3 className="mt-4 mb-2 text-sm font-semibold">
        {es ? 'Operaciones visibles' : 'Trades shown'} · {date(from)} – {date(through)}
      </h3>
      {!rows.length && (
        <p role="status">{es ? 'No hubo cierres en este período.' : 'No exits in this period.'}</p>
      )}
      <ol
        className="max-h-96 overflow-y-auto"
        tabIndex={0}
        aria-label={es ? 'Posiciones cerradas' : 'Closed positions'}
      >
        {rows.map((r, i) => (
          <li
            className="flex flex-wrap items-center justify-between gap-2 border-t border-brand-line py-3 pr-2"
            key={r.symbol + r.closed + i}
          >
            <div>
              <strong>{r.symbol}</strong>
              <p className="text-xs text-brand-muted">
                {date(r.opened)} → {date(r.closed)}
              </p>
            </div>
            <span
              className={
                'text-base font-semibold tabular-nums ' +
                (r.pct > 0
                  ? 'text-brand-emerald-soft'
                  : r.pct < 0
                    ? 'text-rose-300'
                    : 'text-brand-muted')
              }
            >
              {pct(r.pct)}
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}
