/**
 * Trading performance dashboard
 *
 * Filters journal outcomes by period and position type, displays the calculated summary, and
 * plots individual closes or unweighted averages.
 */

import { useLanguage } from '../lib/language-context.js'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  formatHoldingDays,
  formatPercentage,
  formatReturn,
  localDate,
  performanceYears,
  returnChartScale,
  tradingPerformance,
} from '../lib/trading-log.js'

const picker =
  'mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-brand-line bg-neutral-950 px-3 py-2 text-base text-neutral-200 focus:border-brand-emerald-soft focus:outline-none'
const monthOptions = (locale) =>
  Array.from({ length: 12 }, (_, i) => [
    String(i + 1).padStart(2, '0'),
    new Date(Date.UTC(2020, i, 1)).toLocaleDateString(locale, { month: 'long', timeZone: 'UTC' }),
  ])
const color = (value) =>
  value == null
    ? 'text-neutral-200'
    : value > 0
      ? 'text-brand-emerald-soft'
      : value < 0
        ? 'text-rose-400'
        : 'text-neutral-200'
const countLabel = (count, t) => t(count === 1 ? '{count} trade' : '{count} trades', { count })
function periodLabel(key, grouping, locale, short = false) {
  if (grouping === 'year') return key
  const date = new Date(key + (grouping === 'month' ? '-01' : '') + 'T00:00:00Z')
  return date.toLocaleDateString(
    locale,
    grouping === 'month'
      ? { month: short ? 'short' : 'long', year: short ? '2-digit' : 'numeric', timeZone: 'UTC' }
      : {
          ...(short ? { day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' }),
          timeZone: 'UTC',
        },
  )
}
function Metric({ label, value, detail, tone = 'text-neutral-100' }) {
  return (
    <div className="min-w-0 rounded-xl border border-brand-line bg-neutral-950 p-3 sm:p-4">
      <dt className="text-xs leading-snug text-brand-muted">{label}</dt>
      <dd className={'mt-1.5 break-words text-xl font-bold tabular-nums sm:text-2xl ' + tone}>
        {value}
      </dd>
      {detail && <dd className="mt-1 break-words text-xs text-neutral-400">{detail}</dd>}
    </div>
  )
}
// Display the time series on a shared zero baseline and let the user inspect each period.
export function PerformanceChart({ periods: aggregates, grouping, positions }) {
  const [individual, setIndividual] = useState(true)
  const periods = useMemo(
    () =>
      individual
        ? positions.map((trade, i) => ({
            ...trade,
            key: 'trade-' + trade.key,
            average: trade.returnPct,
            ordinal: i + 1,
          }))
        : aggregates,
    [individual, positions, aggregates],
  )
  const { t, locale } = useLanguage()
  function label(item) {
    return individual
      ? '#' + item.ordinal + ' · ' + item.symbol + ' · ' + periodLabel(item.closedOn, 'day', locale)
      : periodLabel(item.key, grouping, locale) + ' · ' + countLabel(item.count, t)
  }
  const [picked, setPicked] = useState(null)
  const scrollRef = useRef(null)
  const latestKey = periods.at(-1)?.key
  useEffect(() => {
    const view = scrollRef.current
    if (view) view.scrollLeft = view.scrollWidth - view.clientWidth
  }, [latestKey, grouping, individual])
  const active = periods.find((p) => p.key === picked) ?? periods.at(-1)
  if (!active)
    return (
      <p className="rounded-lg border border-brand-line bg-neutral-950 p-5 text-center text-sm text-neutral-400">
        {t('Close a position in this period to see performance here.')}
      </p>
    )
  const scale = returnChartScale(periods)
  return (
    <div className="rounded-xl border border-brand-line bg-neutral-950 p-3 sm:p-4">
      <div
        className="mb-4 inline-flex rounded-full border border-brand-line p-1"
        role="group"
        aria-label={t('Chart view')}
      >
        {[
          [true, t('Per trade')],
          [false, t('Averages')],
        ].map(([single, title]) => (
          <button
            type="button"
            className="glass-segment min-h-11 rounded-full px-4 text-xs font-semibold text-neutral-300"
            key={title}
            aria-pressed={individual === single}
            onClick={() => {
              setIndividual(single)
              setPicked(null)
            }}
          >
            {title}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">
            {individual ? t('Return per closed position') : t('Average return over time')}
          </h3>
          <p className="mt-1 text-xs text-brand-muted">{label(active)}</p>
        </div>
        <span className={'text-2xl font-bold tabular-nums ' + color(active.average)}>
          {formatReturn(active.average, locale)}
        </span>
      </div>
      <div
        className="mt-4 grid grid-cols-[minmax(3.2rem,auto)_minmax(0,1fr)] items-start gap-2"
        role="group"
        aria-label={individual ? t('Returns by position') : t('Average reported returns by period')}
      >
        <div
          className="relative h-40 min-w-0 text-[10px] tabular-nums text-brand-muted"
          aria-hidden="true"
        >
          <span className="absolute right-0 top-0">{formatReturn(scale.max, locale)}</span>
          {scale.zero > 12 && scale.zero < 88 && (
            <span className="absolute right-0 -translate-y-1/2" style={{ top: scale.zero + '%' }}>
              0%
            </span>
          )}
          <span className="absolute bottom-0 right-0">{formatReturn(scale.min, locale)}</span>
        </div>
        <div ref={scrollRef} className="min-w-0 overflow-x-auto pb-2">
          <div
            className="relative flex w-full"
            style={{ minWidth: periods.length * (individual ? 84 : 42) + 'px' }}
          >
            <div className="pointer-events-none absolute inset-x-0 top-0 h-40" aria-hidden="true">
              <div
                className="absolute inset-x-0 border-t border-brand-line"
                style={{ top: scale.zero + '%' }}
              />
              <div className="absolute inset-x-0 top-0 border-t border-dashed border-brand-line" />
              <div className="absolute inset-x-0 bottom-0 border-t border-dashed border-brand-line" />
            </div>
            {periods.map((period) => {
              const bar = scale.bar(period.average),
                selected = active.key === period.key
              return (
                <button
                  key={period.key}
                  type="button"
                  onClick={() => setPicked(period.key)}
                  aria-pressed={selected}
                  aria-label={
                    individual
                      ? label(period) + ' · ' + formatReturn(period.average, locale)
                      : t('{period}: {return} average, {count}', {
                          period: periodLabel(period.key, grouping, locale),
                          return: formatReturn(period.average, locale),
                          count: countLabel(period.count, t),
                        })
                  }
                  className={
                    'relative min-w-[38px] flex-1 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-brand-gold hover:bg-neutral-100/5 ' +
                    (selected ? 'bg-neutral-100/5' : '')
                  }
                >
                  <span className="relative block h-40" aria-hidden="true">
                    <span
                      className={
                        'absolute left-1/2 -translate-x-1/2 w-1/2 max-w-14 rounded-t-sm ' +
                        (period.average > 0
                          ? 'bg-brand-emerald'
                          : period.average < 0
                            ? 'bg-rose-400'
                            : 'bg-neutral-400') +
                        (selected ? ' opacity-100' : ' opacity-70')
                      }
                      style={{
                        top: bar.top + '%',
                        height: period.average === 0 ? '2px' : bar.height + '%',
                        ...(period.average === 0 ? { transform: 'translateY(-1px)' } : {}),
                      }}
                    />
                  </span>
                  <span
                    className={
                      'mt-1 block px-1 text-[10px] font-medium ' +
                      (selected ? 'text-neutral-100' : 'text-brand-muted')
                    }
                    aria-hidden="true"
                  >
                    {individual ? (
                      <>
                        <span className="block truncate">{period.symbol}</span>
                        <span className={'block tabular-nums ' + color(period.average)}>
                          {formatReturn(period.average, locale)}
                        </span>
                      </>
                    ) : (
                      periodLabel(period.key, grouping, locale, true)
                    )}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </div>
      <p className="mt-2 text-xs text-brand-muted">
        {t(
          individual
            ? 'One bar per closed position. Select a bar for the closing date and return.'
            : grouping === 'year'
              ? 'Select a bar for details. Annual averages; periods without closures are omitted.'
              : grouping === 'month'
                ? 'Select a bar for details. Monthly averages; periods without closures are omitted.'
                : 'Select a bar for details. Daily averages; periods without closures are omitted.',
        )}
      </p>
      <details className="mt-3 border-t border-brand-line pt-3">
        <summary className="cursor-pointer text-xs font-medium text-neutral-300">
          {individual ? t('View closed trades') : t('View period results')}
        </summary>
        <div className="mt-2 max-h-80 overflow-auto">
          <table className="w-full text-left text-xs tabular-nums">
            <thead className="text-brand-muted">
              <tr>
                <th scope="col" className="py-2 pr-2">
                  {individual ? t('Ticker') : t('Period')}
                </th>
                <th scope="col" className="p-2 text-right">
                  {individual ? t('Closing date') : t('Trades')}
                </th>
                <th scope="col" className="py-2 pl-2 text-right">
                  {individual ? t('Trade return') : t('Avg. return')}
                </th>
              </tr>
            </thead>
            <tbody>
              {periods.map((p) => (
                <tr key={p.key} className="border-t border-brand-line">
                  <th scope="row" className="py-2 pr-2 font-medium text-neutral-300">
                    {individual ? p.symbol : periodLabel(p.key, grouping, locale)}
                  </th>
                  <td className="p-2 text-right">
                    {individual ? periodLabel(p.closedOn, 'day', locale) : p.count}
                  </td>
                  <td className={'py-2 pl-2 text-right font-medium ' + color(p.average)}>
                    {formatReturn(p.average, locale)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  )
}

// Select actual/practice and period filters before computing presentation-ready metrics.
export default function TradingPerformance({ rows, mode, onModeChange, loading, error, limited }) {
  const { t, locale } = useLanguage()
  const [year, setYear] = useState('all')
  const [month, setMonth] = useState('all')
  const today = localDate()
  const practice = mode === 'practice'
  const years = useMemo(() => performanceYears(rows, practice, today), [rows, practice, today])
  const activeYear = year
  const availableYears =
    years.includes(year) || year === 'all'
      ? years
      : [...years, year].sort((a, b) => b.localeCompare(a))
  const activeMonth = activeYear === 'all' ? 'all' : month
  const summary = useMemo(
    () => tradingPerformance(rows, { practice, year: activeYear, month: activeMonth, today }),
    [rows, practice, activeYear, activeMonth, today],
  )
  function chooseMode(next) {
    if (next === mode) return
    setYear('all')
    setMonth('all')
    onModeChange(next)
  }
  const isReady = !loading && !error
  return (
    <section
      className="space-y-4 rounded-xl border border-brand-line bg-brand-panel p-4 sm:p-5"
      aria-labelledby="trading-performance-heading"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="trading-performance-heading" className="text-lg font-semibold">
          {t('Trading performance')}
        </h2>
        <div
          className="flex gap-1 rounded-full border border-brand-line bg-neutral-950 p-1"
          role="group"
          aria-label={t('Position type')}
        >
          {[
            ['actual', t('Actual')],
            ['practice', t('Practice')],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={mode === value}
              className="glass-segment min-h-11 px-4 py-2 text-xs font-semibold text-neutral-300"
              onClick={() => chooseMode(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {practice && (
        <p className="text-xs text-amber-300">
          {t('Practice results only · Separate from actual positions.')}
        </p>
      )}
      <div className="grid grid-cols-2 gap-3 sm:max-w-sm">
        <label className="min-w-0 text-xs font-medium text-brand-muted" htmlFor="performance-year">
          {t('Year')}
          <select
            id="performance-year"
            className={picker}
            value={activeYear}
            onChange={(event) => {
              setYear(event.target.value)
              setMonth('all')
            }}
            disabled={!isReady}
          >
            <option value="all">{t('All time')}</option>
            {availableYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-0 text-xs font-medium text-brand-muted" htmlFor="performance-month">
          {t('Month')}
          <select
            id="performance-month"
            className={picker + ' disabled:opacity-50'}
            value={activeMonth}
            onChange={(event) => setMonth(event.target.value)}
            disabled={!isReady || activeYear === 'all'}
          >
            <option value="all">{activeYear === 'all' ? t('All months') : t('Full year')}</option>
            {monthOptions(locale).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!isReady ? (
        <p role="status" className="py-5 text-center text-sm text-neutral-400">
          {loading
            ? t('Loading trading performance…')
            : t('Performance unavailable until the Trading Log can be loaded.')}
        </p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Metric
              label={t('Average return')}
              value={formatReturn(summary.average, locale)}
              tone={color(summary.average)}
              detail={t('Equal weight per trade')}
            />
            <Metric
              label={t('Win rate')}
              value={formatPercentage(summary.winRate, locale)}
              detail={
                summary.closed
                  ? t('{positive} profitable / {closed} closed', {
                      positive: summary.positive,
                      closed: summary.closed,
                    })
                  : t('No closed positions')
              }
            />
            <Metric
              label={t('Avg. holding period')}
              value={formatHoldingDays(summary.averageHoldingDays, locale)}
              detail={
                summary.holdingCount < summary.closed ? t('Based on available dates') : undefined
              }
            />
            <Metric
              label={t('Closed positions')}
              value={summary.closed}
              detail={t('{positive} wins · {negative} losses · {flat} flat', {
                positive: summary.positive,
                negative: summary.negative,
                flat: summary.flat,
              })}
            />
            <Metric
              label={t('Best trade')}
              value={formatReturn(summary.best?.returnPct, locale)}
              tone={color(summary.best?.returnPct)}
              detail={summary.best?.symbol}
            />
            <Metric
              label={t('Worst trade')}
              value={formatReturn(summary.worst?.returnPct, locale)}
              tone={color(summary.worst?.returnPct)}
              detail={summary.worst?.symbol}
            />
          </dl>
          <PerformanceChart
            key={mode + '-' + activeYear + '-' + activeMonth}
            positions={summary.positions}
            periods={summary.periods}
            grouping={summary.grouping}
          />
          <p className="text-xs leading-relaxed text-brand-muted">
            {t(
              'Self-reported closed positions, grouped by closing date. Win rate includes flat trades in the denominator. Average return is not portfolio ROI; no investment amounts are collected.',
            )}
            {limited ? t(' Only the latest 2,000 loaded entries are covered.') : ''}
          </p>
        </>
      )}
    </section>
  )
}
