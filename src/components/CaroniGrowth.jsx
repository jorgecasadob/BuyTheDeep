import { useEffect, useState } from 'react'
import { getAuthClient } from '../lib/auth-client.js'
import { useLanguage } from '../lib/language-context.js'

export default function CaroniGrowth({ history, preview = false }) {
  const { language, locale } = useLanguage(),
    es = language === 'es'
  const [data, set] = useState(null),
    [busy, saving] = useState(false),
    [message, notify] = useState('')
  // Only the trade average uses the latest 21 exits. Account returns come from separate snapshots.
  const rows = (history?.rows || [])
    .filter((x) => Number.isFinite(x.pct))
    .sort((a, b) => b.closed.localeCompare(a.closed))
    .slice(0, 21)
  const avg = rows.length ? rows.reduce((n, x) => n + x.pct, 0) / rows.length : null
  const pct = (n) =>
    Number.isFinite(n)
      ? new Intl.NumberFormat(locale, {
          style: 'percent',
          maximumFractionDigits: 2,
          signDisplay: 'exceptZero',
        }).format(n / 100)
      : '—'
  const date = (d) =>
    new Date(d + 'T00:00:00Z').toLocaleDateString(locale, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    })
  async function load() {
    const { data, error } = await (await getAuthClient()).rpc('caroni_growth')
    if (error || !Array.isArray(data)) throw Error()
    return data
  }
  useEffect(() => {
    let active = true
    load()
      .then((d) => {
        if (active) set(d)
      })
      .catch(() => {
        if (active) set(false)
      })
    return () => {
      active = false
    }
  }, [])
  async function save(e) {
    e.preventDefault()
    const form = e.currentTarget,
      values = new FormData(form)
    const num = (k) => (values.get(k) === '' ? null : Number(values.get(k)))
    const all_rate = num('all'),
      ytd_rate = num('ytd')
    if (all_rate === null && ytd_rate === null)
      return notify(es ? 'Introduce un porcentaje.' : 'Enter a percentage.')
    saving(true)
    notify('')
    try {
      const { error } = await (
        await getAuthClient()
      ).rpc('caroni_record_growth', {
        snapshot_day: values.get('day'),
        all_rate,
        ytd_rate,
      })
      if (error) throw error
      set(await load())
      form.reset()
      notify(es ? 'Datos actualizados.' : 'Snapshot saved.')
    } catch {
      notify(
        es
          ? 'Comprueba los datos y vuelve a actualizar.'
          : 'Check your figures and refresh holdings.',
      )
    } finally {
      saving(false)
    }
  }
  const all = (data || []).filter((x) => x.kind === 'all'),
    last = all.at(-1),
    ytd = (data || []).filter((x) => x.kind === 'ytd').at(-1)
  const cards = [
    [
      es ? 'Crecimiento histórico' : 'Portfolio growth · All time',
      last?.rate,
      last && (
        <>
          <span className="block">
            {es ? 'Diciembre de 2020 al ' : 'December 2020 to '}
            {new Date(last.day + 'T00:00:00Z').toLocaleDateString(es ? 'es-ES' : 'en-US', {
              month: 'long',
              day: 'numeric',
              year: 'numeric',
              timeZone: 'UTC',
            })}
          </span>
          <span className="mt-1 block">Trading 212</span>
        </>
      ),
    ],
    [
      (es ? 'Desde enero' : 'Year to date') +
        (ytd?.source === 'statement' ? (es ? ' (estimado)' : ' (est.)') : ''),
      ytd?.rate,
      ytd && 'Invest · ' + date(ytd.day),
    ],
    [
      es ? 'Rentabilidad media estimada por operación' : 'Estimated average return per trade',
      avg,
      !history
        ? '—'
        : rows.length === 1
          ? es
            ? 'Último cierre calculado'
            : 'Last calculated exit'
          : rows.length === 0
            ? es
              ? 'Sin cierres calculados'
              : 'No calculated exits'
            : es
              ? 'Últimos ' + rows.length + ' cierres calculados'
              : 'Last ' + rows.length + ' calculated exits',
    ],
  ]
  return (
    <section className="space-y-3" aria-label={es ? 'Rendimiento' : 'Performance'}>
      <dl className="grid gap-3 md:grid-cols-3">
        {cards.map(([label, n, detail], i) => (
          <div
            key={label}
            className="rounded-2xl border border-brand-line bg-brand-panel p-5"
            style={
              i === 0
                ? {
                    background: 'linear-gradient(125deg,#103c32,#101d19)',
                    color: '#fff',
                  }
                : {}
            }
          >
            <dt className="text-sm font-semibold">{label}</dt>
            <dd
              className={
                'my-2 text-3xl font-bold tabular-nums ' +
                (n < 0 ? 'text-rose-300' : 'text-brand-emerald-soft')
              }
            >
              {pct(n)}
            </dd>
            <dd className="text-xs" style={{ opacity: 0.8 }}>
              {detail || '—'}
            </dd>
          </div>
        ))}
      </dl>
      {all.length > 1 && <Trend rows={all} date={date} pct={pct} es={es} />}
      <p className="text-xs text-brand-muted">
        {es
          ? 'La cuenta Invest incluye posiciones abiertas y movimientos de efectivo. La media solo incluye operaciones seleccionadas con rendimiento calculado.'
          : 'Invest account returns include open holdings and cash flows. The trade average covers selected closed swings with calculated returns.'}
      </p>
      {data === false && (
        <p role="alert">
          {es
            ? 'Faltan los datos de crecimiento. Comprueba la instalación SQL y actualiza la cartera.'
            : 'Growth unavailable. Check the SQL setup and refresh holdings.'}
        </p>
      )}
      {!preview && data && (
        <details className="text-sm">
          <summary className="cursor-pointer text-brand-emerald-soft">
            {es ? 'Actualizar rendimientos · Solo propietario' : 'Update returns · Owner only'}
          </summary>
          <p className="my-3">
            {es
              ? 'Copia los porcentajes de Trading 212 para la fecha elegida. Los campos vacíos se conservan. Una nueva cifra sustituye la del mismo día.'
              : 'Enter Trading 212 percentages for the selected date. Leave a field blank to keep it unchanged. An entry replaces the same day’s figure.'}
          </p>
          <form onSubmit={save} className="flex flex-wrap gap-3 items-end">
            {['day', 'all', 'ytd'].map((key, i) => (
              <label key={key} className="min-w-0">
                {
                  (es
                    ? ['Fecha', 'Histórico (%)', 'Desde enero (%)']
                    : ['Date', 'All time (%)', 'YTD (%)'])[i]
                }
                <input
                  name={key}
                  required={!i}
                  type={i ? 'number' : 'date'}
                  min={i ? -100 : undefined}
                  step={i ? '0.0001' : undefined}
                  className="block rounded-xl bg-brand-base border border-brand-line p-3 w-full"
                />
              </label>
            ))}
            <button className="glass-primary p-3" disabled={busy}>
              {es ? 'Guardar' : 'Save snapshot'}
            </button>
          </form>
          <p role="status">{message}</p>
        </details>
      )}
    </section>
  )
}
function Trend({ rows, date, pct, es }) {
  const t = rows.map((r) => Date.parse(r.day)),
    v = rows.map((r) => r.rate),
    lo = Math.min(...v),
    hi = Math.max(...v)
  return (
    <figure className="rounded-xl border border-brand-line p-4">
      <figcaption>
        {es ? 'Histórico · Puntos registrados' : 'All time · Recorded snapshots'}
      </figcaption>
      <svg aria-hidden="true" viewBox="0 0 640 120" className="w-full">
        <polyline
          fill="none"
          stroke="#55d7ae"
          strokeWidth="3"
          points={rows
            .map((r, i) =>
              [
                5 + (630 * (t[i] - t[0])) / (t.at(-1) - t[0]),
                hi === lo ? 60 : 110 - (100 * (r.rate - lo)) / (hi - lo),
              ].join(','),
            )
            .join(' ')}
        />
      </svg>
      <div className="flex flex-wrap justify-between text-xs">
        {[rows[0], rows.at(-1)].map((r) => (
          <span key={r.day}>
            {date(r.day)} · {pct(r.rate)}
          </span>
        ))}
      </div>
    </figure>
  )
}
