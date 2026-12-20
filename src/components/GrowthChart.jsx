import { useLanguage } from '../lib/language-context.js'

// Plot monthly balances directly. A shared zero baseline also handles declines.
export default function GrowthChart({ series, years, setYears, money }) {
  const { language, locale } = useLanguage()
  const es = language === 'es'
  const points = series.slice(0, years * 12 + 1)
  const end = points.at(-1)
  const peak = Math.max(1, ...points.map((p) => p.value))
  const tick = new Intl.NumberFormat(locale, { notation: 'compact', maximumSignificantDigits: 3 })
  const x = (month) => 6 + (278 * month) / (years * 12)
  const y = (value) => 153 - (139 * value) / peak
  const path = points
    .map(({ value }, m) => (m ? 'L' : 'M') + x(m).toFixed(2) + ' ' + y(value).toFixed(2))
    .join(' ')
  const title = es ? 'Crecimiento de la cartera' : 'Portfolio growth'
  return (
    <section
      className="space-y-3 rounded-xl border border-brand-line p-3 tabular-nums"
      aria-label={title}
    >
      <h3 className="font-semibold">{title}</h3>
      <div role="group" aria-label={es ? 'Plazo' : 'Time horizon'} className="flex flex-wrap gap-1">
        {[5, 10, 20].map((n) => (
          <button
            type="button"
            key={n}
            className={
              (years === n ? 'glass-primary' : 'glass-secondary') +
              ' flex-1 min-h-11 px-2 text-xs font-semibold whitespace-nowrap'
            }
            aria-pressed={n === years}
            onClick={() => setYears(n)}
          >
            {n} {es ? 'años' : 'years'}
          </button>
        ))}
      </div>
      <div aria-live="polite" aria-atomic="true" className="space-y-1">
        <p className="text-xs text-brand-muted">
          {es ? 'Valor simulado en USD' : 'Simulated value in USD'}
        </p>
        <strong className="block text-2xl tracking-tight break-all text-brand-emerald-soft">
          {money(end.value)}
        </strong>
      </div>
      <svg
        viewBox="0 0 372 185"
        className="block w-full text-brand-emerald"
        role="img"
        aria-label={
          title +
          ' · ' +
          years +
          (es ? ' años' : ' years') +
          ' · ' +
          money(points[0].value) +
          ' → ' +
          money(end.value)
        }
      >
        <defs>
          <linearGradient id="growth-fill" x2="0" y2="100%">
            <stop stopColor="currentColor" stopOpacity=".24" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[1, 0.5, 0].map((f) => (
          <g key={f} className="text-brand-muted">
            <line
              x1="6"
              x2="284"
              y1={y(peak * f)}
              y2={y(peak * f)}
              stroke="currentColor"
              opacity=".35"
              strokeDasharray="3 4"
            />
            <text x="370" y={y(peak * f) + 5} textAnchor="end" fill="currentColor" fontSize="14">
              {tick.format(peak * f)}
            </text>
          </g>
        ))}
        <path d={path + 'L284 153H6Z'} fill="url(#growth-fill)" />
        <path
          d={path}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <circle cx="284" cy={y(end.value)} r="8" fill="currentColor" opacity=".16" />
        <circle cx="284" cy={y(end.value)} r="4" fill="currentColor" />
        {[0, Math.floor(years / 2), years].map((n, i) => (
          <text
            key={n}
            x={x(n * 12)}
            y="178"
            textAnchor={['start', 'middle', 'end'][i]}
            fill="currentColor"
            className="text-brand-muted"
            fontSize="14"
          >
            {n ? (es ? 'Año ' : 'Year ') + n : es ? 'Hoy' : 'Today'}
          </text>
        ))}
      </svg>
      <div className="flex flex-wrap justify-between gap-2 text-sm break-all">
        <span>
          {es ? 'Aportado' : 'Paid in'} {money(end.paid)}
        </span>
        <span>
          {es ? 'Resultado' : 'Gain/loss'} {money(end.value - end.paid)}
        </span>
      </div>
    </section>
  )
}
