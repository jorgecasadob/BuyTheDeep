/**
 * Long-range price history
 *
 * Retrieves the available historical closing prices and renders an interactive line chart with
 * the actual covered date range.
 */

import { useLanguage } from '../lib/language-context.js'
import { apiFetch } from '../lib/auth-client.js'
import { useEffect, useMemo, useRef, useState } from 'react'

const HEIGHT = 272,
  L = 58,
  R = 16,
  T = 14,
  B = 34
const PH = HEIGHT - T - B
// Chart rendering and pointer-driven date/price selection.
function HistoryLine({ data, currency }) {
  const { t, locale } = useLanguage()
  const amount = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
  const dateLabel = (d) =>
    new Date(d + 'T00:00:00Z').toLocaleDateString(locale, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    })
  const money = (price, currency) => `${currency === 'USD' ? '$' : ''}${amount.format(price)}`
  const [hover, setHover] = useState(null)
  const [width, setWidth] = useState(720)
  const chartRef = useRef(null)
  useEffect(() => {
    const element = chartRef.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.max(240, Math.round(entry.contentRect.width))),
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  const WIDTH = width,
    PW = WIDTH - L - R
  const points = data.points
  const { coordinates, path, min, max, span, peak, change } = useMemo(() => {
    const prices = points.map((p) => p.price)
    const min = Math.min(...prices)
    const max = Math.max(...prices)
    const lo = Math.max(0, min - (max - min || max) * 0.06)
    const hi = max + (max - min || max) * 0.06
    const start = Date.parse(points[0].date),
      end = Date.parse(points.at(-1).date)
    const coordinates = points.map((p) => ({
      x: L + (PW * (Date.parse(p.date) - start)) / (end - start),
      y: T + (PH * (hi - p.price)) / (hi - lo),
    }))
    return {
      coordinates,
      path: coordinates
        .map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(2)},${p.y.toFixed(2)}`)
        .join(' '),
      min: lo,
      max: hi,
      span: end - start,
      peak: max,
      change: (points.at(-1).price / points[0].price - 1) * 100,
    }
  }, [points, PW])
  const active = hover == null ? points.length - 1 : Math.min(hover, points.length - 1)
  const current = points[active]
  const pos = coordinates[active]
  const latest = points.at(-1)
  const lastPos = coordinates.at(-1)
  const labels = [0, 0.25, 0.5, 0.75, 1]
  const xLabels = width < 480 ? [0, 0.5, 1] : labels
  function move(event) {
    const bounds = event.currentTarget.getBoundingClientRect()
    const x = ((event.clientX - bounds.left) / bounds.width) * WIDTH
    let left = 0,
      right = coordinates.length - 1
    while (left < right) {
      const mid = Math.floor((left + right) / 2)
      if (coordinates[mid].x < x) left = mid + 1
      else right = mid
    }
    if (left > 0 && Math.abs(coordinates[left - 1].x - x) < Math.abs(coordinates[left].x - x))
      left--
    setHover(left)
  }
  return (
    <div>
      <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-2xl font-semibold tabular-nums">
          {money(current.price, currency)}
        </span>
        <span className="text-sm text-neutral-400">
          {dateLabel(current.date)} ·{' '}
          {hover === null ? t('Last available close') : t('Historical close')}
        </span>
      </div>
      <div className="mt-3 rounded-lg border border-brand-line bg-neutral-950 px-1 py-2 sm:px-2">
        <div ref={chartRef}>
          <svg
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            className="block h-auto w-full touch-pan-y"
            role="img"
            aria-label={t(
              'Historical closing price line from {from} to {to}. Last close {price}.',
              {
                from: dateLabel(data.from),
                to: dateLabel(data.to),
                price: money(latest.price, currency),
              },
            )}
            onPointerMove={move}
            onPointerDown={move}
            onPointerLeave={() => setHover(null)}
          >
            {labels.map((f) => {
              const y = T + f * PH
              return (
                <g key={f}>
                  <line
                    x1={L}
                    x2={WIDTH - R}
                    y1={y}
                    y2={y}
                    stroke="var(--color-brand-line)"
                    strokeDasharray="3 5"
                  />
                  <text
                    x={L - 7}
                    y={y + 4}
                    fill="var(--color-brand-muted)"
                    fontSize="12"
                    textAnchor="end"
                  >
                    {money(max - f * (max - min), currency)}
                  </text>
                </g>
              )
            })}
            {xLabels.map((f) => {
              const x = L + f * PW
              const d = new Date(Date.parse(data.from) + span * f)
              return (
                <text
                  key={f}
                  x={x}
                  y={HEIGHT - 10}
                  textAnchor={f === 0 ? 'start' : f === 1 ? 'end' : 'middle'}
                  fontSize="12"
                  fill="var(--color-brand-muted)"
                >
                  {span > 2 * 365 * 86400000
                    ? d.getUTCFullYear()
                    : d.toLocaleDateString(locale, {
                        month: 'short',
                        year: '2-digit',
                        timeZone: 'UTC',
                      })}
                </text>
              )
            })}
            <path
              d={path}
              fill="none"
              stroke="var(--color-brand-gold)"
              strokeWidth="2.1"
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
            <circle cx={lastPos.x} cy={lastPos.y} r="3.5" fill="var(--color-brand-gold)" />
            {hover !== null && (
              <g>
                <line
                  x1={pos.x}
                  x2={pos.x}
                  y1={T}
                  y2={HEIGHT - B}
                  stroke="var(--color-brand-muted)"
                  strokeDasharray="4 4"
                />
                <circle
                  cx={pos.x}
                  cy={pos.y}
                  r="5"
                  stroke="var(--color-brand-panel)"
                  strokeWidth="2"
                  fill="var(--color-brand-gold)"
                />
              </g>
            )}
          </svg>
        </div>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
        <div>
          <dt className="text-brand-muted">{t('First available close')}</dt>
          <dd className="mt-1 font-semibold">{money(points[0].price, currency)}</dd>
        </div>
        <div>
          <dt className="text-brand-muted">{t('Highest close in range')}</dt>
          <dd className="mt-1 font-semibold">{money(peak, currency)}</dd>
        </div>
        <div>
          <dt className="text-brand-muted">{t('Below highest close')}</dt>
          <dd className="mt-1 font-semibold">{amount.format((1 - latest.price / peak) * 100)}%</dd>
        </div>
        <div>
          <dt className="text-brand-muted">{t('Price change in range')}</dt>
          <dd
            className={`mt-1 font-semibold ${change >= 0 ? 'text-brand-emerald-soft' : 'text-rose-300'}`}
          >
            {change >= 0 ? '+' : ''}
            {amount.format(change)}%
          </dd>
        </div>
      </dl>
      <p className="mt-3 text-xs text-brand-muted">
        {t('Available history:') + ' '}
        {dateLabel(data.from)} – {dateLabel(data.to)} · {points.length.toLocaleString(locale)}
        {' ' + t('closing prices ·') + ' '}
        {t(data.source)}.{' '}
        {data.dataType === 'archive'
          ? t('Historical daily closes · 52 weeks')
          : data.simulated
            ? t('Fictional price series for demonstration only.')
            : t('No prices are extrapolated; history may be limited by listing date or plan.')}
      </p>
    </div>
  )
}

// Fetch the symbol’s available history and manage loading, error and empty states.
export default function PriceHistory({ symbol, currency }) {
  const { t, errorText } = useLanguage()
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    let alive = true
    apiFetch(`/api/history?symbol=${encodeURIComponent(symbol)}`, { signal: controller.signal })
      .then(async (r) => {
        const d = await r.json()
        if (!r.ok) throw new Error(d.message || 'Price history unavailable.')
        return d
      })
      .then((d) => {
        if (alive) {
          if (d.symbol !== symbol || !Array.isArray(d.points) || d.points.length < 2)
            throw new Error('Insufficient historical prices.')
          setResult(d)
          setError('')
        }
      })
      .catch((e) => {
        if (alive && e.name !== 'AbortError') setError(e.message || 'Price history unavailable.')
      })
    return () => {
      alive = false
      controller.abort()
    }
  }, [symbol, retry])
  return (
    <section
      className="rounded-xl border border-brand-line bg-brand-panel p-5"
      aria-labelledby="price-history-heading"
    >
      <h3 id="price-history-heading" className="font-semibold">
        {t('Historical price action')}
      </h3>
      <p className="mt-1 text-xs text-neutral-400">
        {t('Maximum available range, up to 20 years · Daily closing prices')}
      </p>
      {result ? (
        <HistoryLine data={result} currency={currency} />
      ) : error ? (
        <div className="mt-4 text-sm text-amber-300" role="alert">
          {errorText(error)}{' '}
          <button
            type="button"
            onClick={() => {
              setError('')
              setRetry((x) => x + 1)
            }}
            className="underline"
          >
            {t('Retry')}
          </button>
        </div>
      ) : (
        <p className="py-12 text-center text-sm text-neutral-400" role="status">
          {t('Loading historical prices…')}
        </p>
      )}
    </section>
  )
}
