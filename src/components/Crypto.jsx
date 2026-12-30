import { useState } from 'react'
import { assets } from '../lib/crypto.js'
import { useLanguage } from '../lib/language-context.js'

// Day numbers keep the synthetic timeline distinct from real market dates.
function Trend({ asset, days }) {
  const { language, locale } = useLanguage()
  const day = language === 'es' ? 'Día' : 'Day'
  const [cursor, select] = useState(days - 1)
  const values = asset.series.slice(-days)
  const low = Math.min(...values),
    high = Math.max(...values)
  const x = (i) => 6 + (274 * i) / (days - 1)
  const y = (v) => 132 - (120 * (v - low)) / (high - low || 1)
  const line = values.map((v, i) => x(i).toFixed(2) + ',' + y(v).toFixed(2)).join(' ')
  const change = values.at(-1) / values[0] - 1
  const tint = change < 0 ? 'text-rose-400' : 'text-brand-emerald-soft'
  const money = new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD' })
  const scale = new Intl.NumberFormat(locale, { maximumFractionDigits: high < 10 ? 2 : 0 })
  const readout = day + ' ' + (365 - days + 1 + cursor) + ' · ' + money.format(values[cursor])
  const gradient = 'fill-' + asset.symbol
  function inspect(e) {
    const bounds = e.currentTarget.getBoundingClientRect()
    const fraction = (((e.clientX - bounds.left) / bounds.width) * 360 - 6) / 274
    select(Math.round(Math.min(1, Math.max(0, fraction)) * (days - 1)))
  }
  return (
    <>
      <div className="flex items-center justify-between flex-wrap gap-1">
        <strong className="text-2xl tracking-tight">{money.format(asset.price)}</strong>
        <span className={tint + ' text-sm font-semibold'}>
          {change < 0 ? '↘' : '↗'}{' '}
          {change.toLocaleString(locale, {
            style: 'percent',
            maximumFractionDigits: 2,
            signDisplay: 'exceptZero',
          })}{' '}
          · {days}D
        </span>
      </div>
      <svg
        viewBox="0 0 360 166"
        role="slider"
        aria-label={asset.symbol + ' · ' + day}
        aria-valuetext={readout}
        aria-valuemin={366 - days}
        aria-valuemax={365}
        aria-valuenow={366 - days + cursor}
        tabIndex={0}
        onPointerDown={inspect}
        onPointerMove={inspect}
        onKeyDown={(e) => {
          const moves = {
            ArrowLeft: cursor - 1,
            ArrowRight: cursor + 1,
            ArrowUp: cursor + 1,
            ArrowDown: cursor - 1,
            Home: 0,
            End: days - 1,
          }
          if (Object.hasOwn(moves, e.key)) {
            e.preventDefault()
            select(Math.max(0, Math.min(days - 1, moves[e.key])))
          }
        }}
        className={tint + ' w-full cursor-crosshair touch-pan-y rounded-lg'}
      >
        <defs>
          <linearGradient id={gradient} x2="0" y2="100%">
            <stop stopColor="currentColor" stopOpacity=".31" />
            <stop offset="1" stopColor="currentColor" stopOpacity=".01" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3].map((i) => (
          <g key={i} className="text-brand-muted">
            <line
              x1="6"
              x2="280"
              y1={12 + i * 40}
              y2={12 + i * 40}
              stroke="currentColor"
              opacity=".3"
              strokeDasharray="3 4"
            />
            <text fill="currentColor" fontSize="13" x="357" y={17 + i * 40} textAnchor="end">
              {scale.format(high - (i * (high - low)) / 3)}
            </text>
          </g>
        ))}
        <polygon points={'6,139 ' + line + ' 280,139'} fill={'url(#' + gradient + ')'} />
        <polyline
          points={line}
          fill="none"
          stroke="currentColor"
          strokeLinejoin="round"
          strokeWidth="1.8"
        />
        <path
          d={'M' + x(cursor) + ' 7V138'}
          stroke="currentColor"
          opacity=".6"
          strokeDasharray="2 3"
        />
        <circle cx={x(cursor)} cy={y(values[cursor])} r="8" fill="currentColor" opacity=".18" />
        <circle
          cx={x(cursor)}
          cy={y(values[cursor])}
          r="4"
          fill="currentColor"
          stroke="var(--color-brand-panel)"
          strokeWidth="1.5"
        />
        {[0, Math.floor(days / 2), days - 1].map((i, j) => (
          <text
            key={i}
            className="text-brand-muted"
            x={x(i)}
            y="160"
            fill="currentColor"
            fontSize="13"
            textAnchor={['start', 'middle', 'end'][j]}
          >
            {day} {366 - days + i}
          </text>
        ))}
      </svg>
      <p className="text-sm font-semibold">{readout}</p>
    </>
  )
}

export default function Crypto() {
  const { t, locale, language } = useLanguage()
  const [expanded, setExpanded] = useState(false)
  const [days, setDays] = useState(90)
  const pct = new Intl.NumberFormat(locale, {
    style: 'percent',
    maximumFractionDigits: 1,
    signDisplay: 'exceptZero',
  })
  return (
    <section className="mt-6 space-y-4">
      <div className="flex flex-wrap gap-3 justify-between items-center">
        <p className="text-sm text-neutral-300 max-w-xl">
          {language === 'es'
            ? 'Precios simulados en USD. Toca la gráfica o usa las flechas para ver cada cierre. Una caída no implica una oportunidad de compra.'
            : 'Simulated USD prices. Touch the chart or use the arrow keys to inspect each close. A decline alone is no reason to buy.'}
        </p>
        <div className="flex gap-1 rounded-full bg-brand-panel p-1 border border-brand-line">
          {[30, 90, 365].map((n) => (
            <button
              key={n}
              className={
                (days === n ? 'glass-primary' : 'glass-secondary') +
                ' min-h-11 px-4 text-sm font-semibold'
              }
              aria-pressed={days === n}
              onClick={() => setDays(n)}
            >
              {n}D
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {(expanded ? assets : assets.slice(0, 4)).map((asset) => (
          <article
            key={asset.symbol}
            className="space-y-3 rounded-2xl border border-brand-line bg-brand-panel p-4 sm:p-5 tabular-nums min-w-0"
          >
            <h2 className="font-bold flex flex-wrap items-center gap-2">
              {asset.symbol}
              <span className="text-xs font-medium text-brand-gold-soft">
                {language === 'es' ? 'Simulación' : 'Simulated'}
              </span>
              <span className="text-xs text-brand-muted">/ USD</span>
              <span className="ml-auto text-sm font-normal text-brand-muted">{asset.name}</span>
            </h2>
            <Trend asset={asset} key={days} days={days} />
            <dl className="space-y-2 border-t border-brand-line pt-3 text-sm">
              {[
                [t('vs 50-day average'), asset.short],
                [t('vs 200-day average'), asset.long],
                [t('vs simulated high'), asset.high],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-2">
                  <dt className="text-neutral-400">{label}</dt>
                  <dd className="font-semibold">{pct.format(value)}</dd>
                </div>
              ))}
            </dl>
          </article>
        ))}
      </div>
      <button
        type="button"
        className="glass-secondary min-h-11 px-4 text-sm"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        {language === 'es'
          ? expanded
            ? 'Ver solo las cuatro primeras'
            : 'Ver también BNB'
          : expanded
            ? 'Show first four only'
            : 'Also show BNB'}
      </button>
    </section>
  )
}
