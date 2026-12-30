/**
 * Company research report
 *
 * Presents price history, strategy checks, alignment points and annual financial statements from
 * the analysis endpoint. Missing data remains visibly unavailable.
 */

import Alignment from './Alignment.jsx'
import { useLanguage } from '../lib/language-context.js'
import PriceHistory from './PriceHistory.jsx'

function formatters(locale) {
  const numberFormat = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
  const compact = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 2 })
  const value = (n, formatter = numberFormat.format) => (n == null ? '—' : formatter(n))
  const pct = (n) => value(n, (v) => `${v > 0 ? '+' : ''}${numberFormat.format(v)}%`)
  const ratio = (n) => value(n, (v) => `${numberFormat.format(v)}×`)
  return { numberFormat, compact, value, pct, ratio }
}

function Stat({ label, data, detail }) {
  return (
    <div className="min-w-0 rounded-lg border border-brand-line bg-neutral-950 p-3">
      <dt className="text-xs text-neutral-400">{label}</dt>
      <dd className="mt-1 break-words text-lg font-semibold tabular-nums">{data}</dd>
      {detail && <p className="mt-1 text-[11px] leading-relaxed text-brand-muted">{detail}</p>}
    </div>
  )
}

// Show mandatory strategy gates separately from optional alignment points.
function GateList({ gates }) {
  const { t } = useLanguage()
  const appearance = {
    pass: 'bg-brand-emerald-wash text-brand-emerald-soft',
    fail: 'bg-rose-950 text-rose-300',
    unknown: 'bg-neutral-800 text-neutral-200',
  }
  const name = { pass: 'Pass', fail: 'Fail', unknown: 'Unknown' }
  return (
    <ul className="divide-y divide-brand-line">
      {gates.map((gate) => (
        <li key={gate.label} className="flex items-center justify-between gap-3 py-2.5">
          <div className="min-w-0">
            <p className="text-sm font-medium">{t(gate.label)}</p>
            <p className="mt-0.5 text-xs text-brand-muted">{t(gate.detail)}</p>
          </div>
          <span
            className={`shrink-0 rounded-md px-2 py-1 text-xs font-semibold ${appearance[gate.state]}`}
          >
            {t(name[gate.state])}
          </span>
        </li>
      ))}
    </ul>
  )
}

// Display earned points only against the available evidence.
function Points({ score, showOwnership }) {
  const { t, locale } = useLanguage()
  const { numberFormat } = formatters(locale)
  const visibleParts = score.parts.filter(
    (part) => showOwnership || part.label !== 'Institutional ownership',
  )
  return (
    <div className="rounded-xl border border-brand-line bg-brand-panel p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold">{t('Provisional strategy alignment')}</h3>
          <div className="mt-2 text-4xl font-semibold tracking-tight tabular-nums">
            {numberFormat.format(score.earnedPoints)}
            <span className="text-xl text-brand-muted"> / {score.availablePoints}</span>
          </div>
          <p className="mt-1 text-xs text-neutral-400">
            {score.availablePoints}
            {' ' + t('of 100 possible points are assessable.')}
          </p>
        </div>
        <span
          className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${score.state === 'fails-gates' ? 'bg-rose-950 text-rose-300' : 'bg-neutral-800 text-neutral-200'}`}
        >
          {score.state === 'fails-gates'
            ? t('Fails required criteria')
            : score.state === 'incomplete'
              ? t('Incomplete assessment')
              : t('Criteria passed')}
        </span>
      </div>
      <Alignment score={score} />
      <div className="mt-5 space-y-3">
        {visibleParts.map((part) => (
          <div key={part.label}>
            <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-1">
              <span className="text-xs text-neutral-300">{t(part.label)}</span>
              <span className="text-xs font-medium tabular-nums text-neutral-200">
                {part.points == null
                  ? t('Not assessed')
                  : `${numberFormat.format(part.points)} / ${part.max}`}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-neutral-800">
              <div
                className="h-full rounded-full bg-brand-gold"
                style={{ width: part.points == null ? '0%' : `${(100 * part.points) / part.max}%` }}
              />
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-brand-muted">{t(part.note)}</p>
          </div>
        ))}
      </div>
      <p className="mt-4 border-t border-brand-line pt-3 text-xs leading-relaxed text-neutral-400">
        {t(
          'Provisional, unbacktested research score. It does not estimate the probability or timing of a recovery.',
        )}
      </p>
    </div>
  )
}

// Render the reported fiscal years, preserving missing individual values.
function FinancialHistory({ financials, currency }) {
  const { t, locale } = useLanguage()
  const { compact, value } = formatters(locale)
  const rows = [
    ['Revenue', 'revenue'],
    ['Net income', 'netIncome'],
    ['EBITDA', 'ebitda'],
    ['Free cash flow', 'freeCashFlow'],
    ['Operating cash flow', 'operatingCashFlow'],
    ['Total assets', 'assets'],
    ['Total liabilities', 'liabilities'],
    ['Total debt', 'debt'],
    ['Cash and equivalents', 'cash'],
  ]
  // Use one heading only when every statement shares the same currency.
  const shared = currency && financials.every((year) => year.currency === currency)
  function amount(year, key) {
    const formatted = value(year[key], compact.format)
    if (shared || !Number.isFinite(year[key])) return formatted
    const unit = ['revenue', 'netIncome', 'ebitda'].includes(key)
      ? year.incomeCurrency
      : ['freeCashFlow', 'operatingCashFlow'].includes(key)
        ? year.cashFlowCurrency
        : year.balanceCurrency
    return formatted + ' ' + (unit || '?')
  }
  if (!financials.length)
    return (
      <p className="text-sm text-neutral-400">{t('No annual financial statements returned.')}</p>
    )
  return (
    <div>
      <p className="mb-1.5 text-sm font-medium text-neutral-300">
        {t(financials.length === 1 ? '{count} fiscal year' : '{count} fiscal years', {
          count: financials.length,
        })}{' '}
        · {financials.map((year) => year.year).join(' · ')}
      </p>
      <p className="mb-4 text-xs text-neutral-400">
        {shared ? currency : t('Currency per value (? = unknown)')}
        {' ' + t('· compact financial amounts')}
      </p>
      {financials.length < 3 && (
        <p className="mb-4 rounded-lg border border-amber-900/60 bg-amber-950/25 p-3 text-xs text-amber-200">
          {t(
            'The provider supplied fewer than three annual periods for this company. Missing years are not estimated.',
          )}
        </p>
      )}
      <div className="space-y-3 md:hidden">
        {financials.map((year) => (
          <section
            key={year.year}
            aria-label={t('Fiscal year {year}', { year: year.year })}
            className="rounded-lg border border-brand-line bg-neutral-950/60 p-4"
          >
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-1">
              <h4 className="text-base font-semibold">
                {t('FY') + ' '}
                {year.year}
              </h4>
              <p className="text-xs text-brand-muted">
                {year.date || t('Fiscal year end not supplied')}
              </p>
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs tabular-nums">
              {rows.map(([label, key]) => (
                <div key={key} className="min-w-0">
                  <dt className="text-neutral-400">{t(label)}</dt>
                  <dd className="mt-1 break-words font-semibold text-neutral-100">
                    {amount(year, key)}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
      <div className="hidden md:block">
        <table className="w-full table-fixed text-left text-xs tabular-nums">
          <colgroup>
            <col style={{ width: '25%' }} />
            {financials.map((year) => (
              <col key={year.year} />
            ))}
          </colgroup>
          <thead className="border-b border-brand-line text-neutral-400">
            <tr>
              <th scope="col" className="py-2 pr-2">
                {t('Metric')}
              </th>
              {financials.map((year) => (
                <th scope="col" className="px-1.5 py-2 text-right" key={year.year}>
                  {t('FY') + ' '}
                  {year.year}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-brand-line">
            {rows.map(([label, key]) => (
              <tr key={key}>
                <th scope="row" className="py-2.5 pr-2 font-normal text-neutral-400">
                  {t(label)}
                </th>
                {financials.map((year) => (
                  <td key={year.year} className="break-words px-1.5 py-2.5 text-right font-medium">
                    {amount(year, key)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// Compose the research report and forward the selected stock to the journal.
export default function CompanyAnalysis({ report, onLogPosition }) {
  const { t, locale, company } = useLanguage()
  const { numberFormat, compact, value, pct, ratio } = formatters(locale)
  const { profile, quote, metrics, score, financials } = report
  const showOwnership = Number.isFinite(metrics.sharesOwned)
  const visibleGates = score.gates.filter(
    (gate) => showOwnership || !gate.label.startsWith('Institutional ownership'),
  )
  const usd = profile.currency === 'USD' || quote.currency === 'USD'
  return (
    <section aria-labelledby="analysis-heading" className="mt-6 space-y-5">
      <div className="rounded-xl border border-brand-line bg-brand-panel p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold tracking-wider text-brand-gold-soft">
              {quote.symbol}
              {' ' + t('· COMPANY ANALYSIS')}
            </p>
            <h2 id="analysis-heading" className="mt-1 text-2xl font-semibold">
              {company(profile.name)}
            </h2>
            <p className="mt-1 text-xs text-neutral-400">
              {[profile.sector, profile.industry]
                .filter(Boolean)
                .map((x) => t(x))
                .join(' · ') || t('Sector unavailable')}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-neutral-400">{t('Quote price')}</p>
            <p className="text-2xl font-semibold tabular-nums">
              {value(quote.price, (n) => (usd ? '$' : '') + numberFormat.format(n))}
            </p>
          </div>
        </div>
        <button
          type="button"
          className="mt-4 min-h-11 glass-secondary px-4 py-2 text-sm font-semibold text-brand-gold-soft"
          onClick={() => onLogPosition(quote)}
        >
          {t('Log position')}
        </button>
        {profile.description && (
          <details className="mt-4 text-sm text-neutral-300">
            <summary className="cursor-pointer text-neutral-400">{t('About the company')}</summary>
            <p className="mt-2 leading-6">{t(profile.description)}</p>
          </details>
        )}
        <dl className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          <Stat
            label={t('Market capitalisation')}
            data={value(metrics.marketCap, (n) => (usd ? '$' : '') + compact.format(n))}
          />
          <Stat label={t('Trailing P/E')} data={ratio(metrics.pe)} />
          <Stat
            label={t('Historical median P/E')}
            data={ratio(metrics.medianPe)}
            detail={t('{count} positive annual ratios', { count: metrics.peHistoryCount })}
          />
          {showOwnership && (
            <Stat
              label={t('Institutional ownership')}
              data={value(metrics.sharesOwned, (n) => `${numberFormat.format(n)}%`)}
            />
          )}
          <Stat
            label={t('EMA 21')}
            data={value(metrics.ema21)}
            detail={t('Price deviation: {value}', { value: pct(metrics.emaOffset) })}
          />
          <Stat
            label={t('ATR 14 as % of close')}
            data={pct(metrics.atrPct)}
            detail={t('Daily volatility, not a recovery forecast')}
          />
          <Stat
            label={t('52-week drawdown')}
            data={metrics.drawdown == null ? '—' : `-${numberFormat.format(metrics.drawdown)}%`}
          />
          <Stat label={t('Distance from 52W low')} data={pct(quote.fromLowPct)} />
          <Stat label={t('Revenue growth YoY')} data={pct(metrics.revenueGrowth)} />
          <Stat label={t('Net debt / EBITDA')} data={ratio(metrics.debtRatio)} />
          <Stat label="Beta" data={value(profile.beta)} />
          <Stat
            label={t('Daily history')}
            data={t('{count} bars', { count: metrics.historyCount })}
            detail={metrics.lastDailyDate || t('No recent daily data')}
          />
        </dl>
        <p className="mt-3 text-xs leading-relaxed text-brand-muted">
          {t(quote.source)} · {quote.simulated ? t('Example date') : t('Market timestamp')}:{' '}
          {quote.marketTimestamp
            ? new Date(quote.marketTimestamp).toLocaleString(locale)
            : quote.marketDate || t('not supplied')}
          {' ' + t('· Analysis generated') + ' '}
          {new Date(report.analysedAt).toLocaleString(locale)}
          {report.cached ? t(' · Cached') : ''}.
        </p>
      </div>
      <PriceHistory
        key={quote.symbol}
        symbol={quote.symbol}
        currency={usd ? 'USD' : profile.currency || quote.currency}
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <Points score={score} showOwnership={showOwnership} />
        <div className="rounded-xl border border-brand-line bg-brand-panel p-5">
          <h3 className="font-semibold">{t('Screening checks')}</h3>
          <p className="mt-1 text-xs text-neutral-400">
            {t('Checks with available data. A confirmed match requires all mandatory criteria.')}
          </p>
          <GateList gates={visibleGates} />
          {!showOwnership && (
            <p className="mt-3 border-t border-brand-line pt-3 text-xs leading-relaxed text-brand-muted">
              {t(
                'Institutional ownership is pending and excluded from the displayed checks. Assessment remains provisional.',
              )}
            </p>
          )}
          {report.issues.length > 0 && (
            <p className="mt-3 text-xs text-amber-300">
              {t('Unavailable datasets:') + ' '}
              {report.issues.map((issue) => t(issue.dataset)).join(', ')}.
            </p>
          )}
        </div>
      </div>
      <div className="rounded-xl border border-brand-line bg-brand-panel p-5">
        <h3 className="mb-4 font-semibold">{t('Five-year financial comparison')}</h3>
        <FinancialHistory financials={financials} currency={report.financialCurrency} />
      </div>
    </section>
  )
}
