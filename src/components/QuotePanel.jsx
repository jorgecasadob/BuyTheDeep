/**
 * Stock quote display
 *
 * Formats the normalised quote, daily change, 52-week range and source information. Missing
 * values are displayed as unavailable rather than zero.
 */

import { useLanguage } from '../lib/language-context.js'
function valueOrDash(value, formatter = String) {
  return value == null ? '—' : formatter(value)
}

function Stat({ label, value }) {
  return (
    <div className="rounded-lg border border-brand-line bg-brand-base p-3.5">
      <dt className="text-xs text-neutral-400">{label}</dt>
      <dd className="mt-1 break-words text-base font-semibold tabular-nums text-neutral-100">
        {value}
      </dd>
    </div>
  )
}

export default function QuotePanel({ quote }) {
  const { t, locale, company } = useLanguage()
  const decimal = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  const compact = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 2 })
  const integer = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })

  function percent(value) {
    return `${value > 0 ? '+' : ''}${decimal.format(value)}%`
  }
  const money = (value) => `${quote.currency === 'USD' ? '$' : ''}${decimal.format(value)}`
  const rangeValid =
    quote.yearHigh != null && quote.yearLow != null && quote.yearHigh > quote.yearLow
  const rangePosition = rangeValid
    ? Math.max(
        0,
        Math.min(100, ((quote.price - quote.yearLow) / (quote.yearHigh - quote.yearLow)) * 100),
      )
    : null
  const marketTime = quote.marketTimestamp
    ? new Date(quote.marketTimestamp).toLocaleString(locale)
    : quote.marketDate || t('Not supplied')
  const changeColor =
    quote.changePct > 0
      ? 'text-brand-emerald-soft'
      : quote.changePct < 0
        ? 'text-rose-400'
        : 'text-neutral-300'

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-sm font-bold text-brand-gold-soft">
            {quote.symbol}
            {quote.exchange && (
              <span className="ml-2 font-normal text-brand-muted">{quote.exchange}</span>
            )}
          </div>
          <h3 className="mt-1 text-xl font-semibold">{company(quote.name)}</h3>
        </div>
        <div>
          <div className="text-3xl font-semibold leading-none tabular-nums">
            {money(quote.price)}
          </div>
          <div className={`mt-1 text-sm font-medium tabular-nums ${changeColor}`}>
            {valueOrDash(quote.changePct, percent)}
          </div>
        </div>
      </div>
      {rangeValid && (
        <div>
          <div className="mb-2 flex justify-between gap-3 text-xs text-neutral-400">
            <span>
              {t('52-week low ·') + ' '}
              {money(quote.yearLow)}
            </span>
            <span>
              {t('52-week high ·') + ' '}
              {money(quote.yearHigh)}
            </span>
          </div>
          <div className="relative my-3 h-2 rounded-full bg-neutral-800">
            <div
              className="absolute -top-1 size-4 rounded-full border-2 border-neutral-900 bg-brand-gold"
              style={{ left: `calc(${rangePosition}% - 8px)` }}
            />
          </div>
        </div>
      )}
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Stat
          label={t('Market cap')}
          value={valueOrDash(
            quote.marketCap,
            (value) => `${quote.currency === 'USD' ? '$' : ''}${compact.format(value)}`,
          )}
        />
        <Stat label={t('From 52W high')} value={valueOrDash(quote.fromHighPct, percent)} />
        <Stat label={t('From 52W low')} value={valueOrDash(quote.fromLowPct, percent)} />
        <Stat label={t('Volume')} value={valueOrDash(quote.volume, integer.format)} />
        <Stat label={t('52W low')} value={valueOrDash(quote.yearLow, money)} />
        <Stat label={t('52W high')} value={valueOrDash(quote.yearHigh, money)} />
      </dl>
      {quote.dataType === 'end-of-day' && (
        <p className="text-sm text-amber-300">
          {t(
            'End-of-day price only. The quote endpoint is unavailable on your plan; the missing metrics have not been estimated.',
          )}
        </p>
      )}
      <div className="space-y-1 border-t border-brand-line pt-3 text-xs leading-relaxed text-neutral-400">
        <p>
          {t('Source:') + ' '}
          {t(quote.source)} ·{' '}
          {quote.simulated
            ? t('Fictional quote')
            : quote.dataType === 'quote'
              ? t('Provider quote')
              : t('End-of-day history')}
          {quote.cached ? t(' · Cached') : ''}
        </p>
        <p>
          {t('Market data as of:') + ' '}
          {marketTime}
        </p>
        <p>
          {t('Retrieved:') + ' '}
          {new Date(quote.retrievedAt).toLocaleString(locale)}
        </p>
        <p className="text-brand-muted">
          {quote.simulated
            ? t('Synthetic prices and company metrics; not actual market data.')
            : quote.dataType === 'archive'
              ? t('Historical close only. No current price is shown.')
              : t(
                  'Data may be delayed or incomplete depending on your plan. Currency is omitted when not established.',
                )}
        </p>
      </div>
    </div>
  )
}
