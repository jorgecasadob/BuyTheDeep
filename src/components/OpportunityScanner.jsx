/**
 * Opportunity scanner
 *
 * Starts or polls the shared server-side scan, displays its progress and ranked candidates, and
 * forwards selected stocks to research or the journal.
 */

import ResearchIdeas from './ResearchIdeas.jsx'
import CommunityPicks from './CommunityPicks.jsx'
import Alignment from './Alignment.jsx'
import { useLanguage } from '../lib/language-context.js'
import { apiFetch } from '../lib/auth-client.js'
import { useEffect, useState } from 'react'

const terminal = (s) => ['complete', 'stopped'].includes(s)

// Fetch scan status or start a shared scan via the authenticated API.
async function snapshot(method, signal) {
  const res = await apiFetch('/api/scan', { method, signal })
  const data = await res.json()
  if (!res.ok) throw new Error(data.message || 'Scanner unavailable.')
  if (!Array.isArray(data.rows)) throw new Error('Invalid scanner response.')
  return data
}

// One ranked candidate card: metrics, qualification state and navigation actions.
function Opportunity({ row, index, horizon, onViewReport, onLogPosition }) {
  const { t, locale, company } = useLanguage()
  const fmt = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
  const compact = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 })
  const n = (v, suffix = '') => (Number.isFinite(v) ? fmt.format(v) + suffix : '—')
  const cash = (v, short = false) =>
    Number.isFinite(v) ? '$' + (short ? compact : fmt).format(v) : '—'
  const { analysis, quote } = row
  const { metrics, score } = analysis
  const confirmed = score.state === 'passes-gates'
  return (
    <article
      id={`candidate-${row.symbol}`}
      tabIndex={-1}
      aria-labelledby={`candidate-title-${row.symbol}`}
      className="candidate-card min-w-0 rounded-xl border border-brand-line bg-brand-panel p-4 sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className="mt-1 text-xs tabular-nums text-brand-muted"
            aria-label={t('Rank {rank}', { rank: index + 1 })}
          >
            {String(index + 1).padStart(2, '0')}
          </span>
          <div className="min-w-0">
            <h3 id={`candidate-title-${row.symbol}`} className="font-bold text-lg leading-tight">
              {row.symbol}
            </h3>
            <p className="text-xs text-neutral-400 truncate">
              {company(analysis.profile.name || quote.name)}
            </p>
            <p className="text-xs text-brand-muted">
              {quote.dataType === 'archive' && quote.marketDate}
            </p>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-semibold tabular-nums text-lg">{cash(quote.price)}</p>
          <p className="text-xs text-brand-gold-soft">
            {n(row.discount, '%')}
            {' ' + t('below 52W high')}
          </p>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg bg-neutral-950/80 p-3 text-xs">
        <div>
          <dt className="text-brand-muted">{t('Market cap')}</dt>
          <dd className="mt-1 font-semibold tabular-nums">{cash(metrics.marketCap, true)}</dd>
        </div>
        <div>
          <dt className="text-brand-muted">
            {quote.dataType === 'archive' ? t('52W high') : t('Trailing P/E')}
          </dt>
          <dd className="mt-1 font-semibold tabular-nums">
            {quote.dataType === 'archive' ? cash(quote.yearHigh) : n(metrics.pe, '×')}
          </dd>
        </div>
        <div>
          <dt className="text-brand-muted">{t('EMA21 deviation')}</dt>
          <dd className="mt-1 font-semibold tabular-nums">{n(metrics.emaOffset, '%')}</dd>
        </div>
        <div>
          <dt className="text-brand-muted">ATR14</dt>
          <dd className="mt-1 font-semibold tabular-nums">{n(metrics.atrPct, '%')}</dd>
        </div>
      </dl>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-bold tabular-nums">
            {n(score.earnedPoints)}/{score.availablePoints}
          </span>
          <span className="text-xs text-neutral-400">{t('alignment')}</span>
          <span
            className={`rounded px-2 py-1 text-[11px] ${confirmed ? 'bg-brand-emerald-wash text-brand-emerald-soft' : 'bg-neutral-800 text-neutral-200'}`}
          >
            {confirmed ? t('Checks passed') : t('Provisional')}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onLogPosition(quote)}
            className="min-h-11 glass-secondary px-3 py-2 text-sm font-medium text-neutral-200"
          >
            {t('Log position')}
          </button>
          <button
            type="button"
            onClick={() => onViewReport(analysis)}
            className="min-h-11 glass-secondary px-3 py-2 text-sm font-medium text-brand-emerald-soft"
          >
            {t('Research →')}
          </button>
        </div>
      </div>
      {horizon && (
        <p className="mt-3 text-xs font-semibold text-brand-emerald-soft">
          {locale.startsWith('es') ? 'Mi propuesta' : 'My idea'} · {horizon}
        </p>
      )}
      <Alignment score={score} compact />
    </article>
  )
}

export default function OpportunityScanner({
  demo = false,
  marketOpen = false,
  children,
  onViewReport,
  onLogPosition,
  onConnection,
}) {
  const { t, locale, errorText, reason, language, company } = useLanguage()
  const es = language === 'es'
  const horizons = {
    short: es ? 'Swing corto · hasta 4 semanas' : 'Short swing · up to 4 weeks',
    long: es ? 'Swing largo · más de 4 semanas a 6 meses' : 'Long swing · over 4 weeks to 6 months',
    hold: es ? 'Mantener · más de 6 meses' : 'Hold · over 6 months',
  }
  const [queue, setQueue] = useState(null)
  const [scan, setScan] = useState(null)
  const [count, setCount] = useState(10)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  // Poll active work; clean up pending requests and timers on unmount or retry.
  useEffect(() => {
    let active = true
    let timer
    const controller = new AbortController()
    async function refresh(start = false) {
      try {
        const data = await snapshot(start ? 'POST' : 'GET', controller.signal)
        if (!active) return
        setScan(data)
        setError('')
        if (data.rows.some((row) => row.quote)) onConnection()
        if (!terminal(data.stage)) timer = setTimeout(() => refresh(), 1500)
        else timer = setTimeout(() => refresh(true), 60_000)
      } catch (e) {
        if (active && e.name !== 'AbortError') setError(e.message || 'Unable to reach the scanner.')
      }
    }
    refresh(true)
    return () => {
      active = false
      clearTimeout(timer)
      controller.abort()
    }
  }, [retry, onConnection])

  // Derive coverage, progress and qualified candidates from the latest server snapshot.
  const universeSize = scan?.universeSize ?? (demo ? 24 : 70)
  const rows = scan?.rows || []
  const candidates = rows.filter(
    (r) => r.analysis && ['incomplete', 'passes-gates'].includes(r.analysis.score.state),
  )
  const visibleCandidates = candidates.slice(0, count)
  const covered = rows.filter((r) => r.quote && r.status !== 'unavailable').length
  const unavailable = rows.filter((r) => ['error', 'unavailable'].includes(r.status)).length
  const shortlisted = rows.filter((r) =>
    ['shortlisted', 'analysed', 'analysis-error'].includes(r.status),
  ).length
  const busy = !error && !terminal(scan?.stage)
  const extra = rows.filter((r) => r.status === 'shortlisted')
  const failed = rows.filter((r) => r.analysis?.score.state === 'fails-gates').length
  return (
    <section className="mt-6 space-y-5">
      {/* The shortlist is the entry point; the same ranked rows drive the full cards below. */}
      <section
        hidden={marketOpen}
        aria-labelledby="candidate-shortlist-title"
        className="rounded-xl border border-brand-line bg-brand-panel p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="candidate-shortlist-title" className="text-xl font-semibold">
              {demo
                ? es
                  ? 'Selecciones históricas de Caroni Trading para swing trading'
                  : 'Caroni Trading’s historical swing-trade picks'
                : es
                  ? 'Las mejores selecciones de Caroni Trading para swing trading este mes'
                  : 'Caroni Trading’s best picks for this month’s swing trades'}
            </h2>
            <p className="mt-1 text-sm text-neutral-400">
              {es
                ? `${visibleCandidates.length} de ${count} selecciones disponibles`
                : `${visibleCandidates.length} of ${count} picks available`}
            </p>
          </div>
          <div className="flex self-start rounded-full border border-brand-line bg-neutral-950 p-1 text-xs font-medium">
            {[10, 20].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setCount(v)}
                aria-pressed={count === v}
                className="glass-segment min-h-10 px-3 py-1.5 text-neutral-300"
              >
                {t('Top') + ' '}
                {v}
              </button>
            ))}
          </div>
        </div>
        {demo && (
          <p role="note" className="mt-3 text-xs font-medium text-brand-muted">
            {es
              ? 'Demostración histórica · Precios del 20 de diciembre de 2024; no son selecciones actuales.'
              : 'Historical demo · Prices as of 20 December 2024; these are not current-market picks.'}
          </p>
        )}
        <p className="mt-3 text-sm text-neutral-300">
          {es
            ? 'Buscamos posibles rebotes en empresas de gran capitalización cotizadas en EE. UU.. Elige una acción para ver su análisis.'
            : 'We look for potential rebounds in large US-listed companies. Select a stock to see our analysis.'}
        </p>
        {visibleCandidates.length > 0 ? (
          <ul className="mt-2 list-disc pl-5 sm:columns-2 sm:gap-6">
            {visibleCandidates.map((row) => (
              <li key={row.symbol} className="break-inside-avoid">
                <button
                  type="button"
                  className="min-h-11 w-full text-left text-sm text-brand-emerald-soft underline underline-offset-4"
                  onClick={() => {
                    // Do not change the URL fragment: Supabase owns authentication fragments.
                    const card = document.getElementById(`candidate-${row.symbol}`)
                    card?.focus({ preventScroll: true })
                    card?.scrollIntoView({ block: 'start' })
                  }}
                >
                  <strong>{row.symbol}</strong>
                  {' · '}
                  <span>{company(row.analysis.profile.name || row.quote.name)}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p role="status" className="mt-3 text-sm text-neutral-400">
            {busy
              ? es
                ? 'Buscando candidatos…'
                : 'Finding candidates…'
              : es
                ? 'Ninguna empresa evaluada disponible.'
                : 'No assessed candidates available.'}
          </p>
        )}
        <div className="mt-4 border-t border-brand-line pt-3">
          <h3 className="text-sm font-semibold">{es ? '¿Por qué estas selecciones?' : 'Why these picks?'}</h3>
          <p className="mt-2 text-sm text-neutral-300">
            {es
              ? 'Filtramos empresas valoradas en al menos 10.000 millones de USD que cotizan un 15% o más por debajo de su máximo de 52 semanas. Evaluamos su cercanía a los mínimos, valoración, salud financiera, tendencia y volatilidad.'
              : 'We screen companies worth at least $10 billion that trade 15% or more below their 52-week high. We assess proximity to lows, valuation, financial health, trend and volatility.'}
          </p>
          <p className="mt-2 text-xs text-brand-muted">
            {es
              ? 'Priorizamos las que pasan los filtros de la estrategia y después las ordenamos por puntos obtenidos y descuento. Si faltan datos, la selección es provisional. No son recomendaciones de compra ni garantizan un rebote.'
              : 'Stocks passing the strategy checks rank first, then by points earned and discount. Missing data keeps a pick provisional. These are not buy recommendations and a rebound is not guaranteed.'}
          </p>
        </div>
      </section>
      {demo && !marketOpen && <CommunityPicks candidates={visibleCandidates} busy={busy} />}
      {children}
      <div hidden={marketOpen} className="space-y-5">
        <div className="rounded-xl border border-brand-line bg-brand-panel p-5">
          <div className="flex flex-wrap justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">{t('Large-cap universe')}</h2>
              <p className="mt-1 text-sm text-neutral-400">
                {universeSize}{' '}
                {demo
                  ? t('US stocks · 20 Dec 2024 close')
                  : t('curated US-listed companies · Automatic daily scan')}
              </p>
            </div>
          </div>
          <div className="scan-metrics mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              [t('Checked'), `${scan?.completedQuotes || 0}/${universeSize}`],
              [t('Usable quotes'), covered],
              [t('Price candidates'), shortlisted],
              [t('Analysed'), `${scan?.completedAnalyses || 0}/${scan?.plannedAnalyses || 0}`],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg border border-brand-line bg-neutral-950 p-3">
                <p className="text-xs text-neutral-400">{label}</p>
                <p className="mt-1 text-xl font-bold tabular-nums">{value}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
            <p role="status" className={busy ? 'text-brand-emerald-soft' : 'text-neutral-400'}>
              {error
                ? t('Scanner unavailable')
                : !scan
                  ? t('Starting scan…')
                  : scan.stage === 'quotes'
                    ? t('Checking the universe…')
                    : scan.stage === 'analysis'
                      ? t('Assessing financials and indicators…')
                      : scan.stage === 'stopped'
                        ? t('Partial scan · interrupted')
                        : t('Scan complete')}
            </p>
            {scan?.finishedAt && (
              <p className="text-brand-muted">
                {t('Last scan:') + ' '}
                {new Date(scan.finishedAt).toLocaleString(locale)}
              </p>
            )}
          </div>
          {busy && (
            <div
              className="mt-2 h-1.5 rounded-full bg-neutral-800"
              role="progressbar"
              aria-label={t('Quotes checked')}
              aria-valuenow={scan?.completedQuotes || 0}
              aria-valuemax={universeSize}
            >
              <div
                className="h-full rounded-full bg-brand-emerald transition-all"
                style={{ width: `${((scan?.completedQuotes || 0) / universeSize) * 100}%` }}
              />
            </div>
          )}
          {error && (
            <p role="alert" className="mt-3 text-sm text-rose-300">
              {errorText(error)}{' '}
              <button type="button" className="underline" onClick={() => setRetry((r) => r + 1)}>
                {t('Retry connection')}
              </button>
            </p>
          )}
          {scan?.stopReason && (
            <p className="mt-3 rounded-md bg-amber-950/40 p-3 text-xs text-amber-200">
              {reason(scan.stopReason)}
            </p>
          )}
          <p className="mt-3 text-xs text-brand-muted">
            {t(
              'Initial screen: $10B+ market cap, at least 15% below the 52-week high. Up to 20 of the largest drawdowns undergo detailed analysis.',
            ) + ' '}
            {demo
              ? t('Historical sample. Earnings and ownership are unavailable.')
              : t(
                  'This is a curated universe, not the complete S&P 500 or Nasdaq-100. Results are shared for 24 hours within this local server.',
                )}
          </p>
          {scan?.budget && (
            <p className="mt-1.5 text-xs text-brand-muted">
              {t('Local API calls:') + ' '}
              {scan.budget.used}/{scan.budget.limit}
              {' ' + t('in the last 24 hours.')}
              {scan.budget.used >= scan.budget.limit &&
                scan.budget.nextAvailableAt &&
                ' ' +
                  t('Next local API call available at {date}.', {
                    date: new Date(scan.budget.nextAvailableAt).toLocaleString(locale),
                  })}
              {scan.nextScanAt &&
                ' ' +
                  t('Next scan eligible {date}.', {
                    date: new Date(scan.nextScanAt).toLocaleString(locale),
                  })}
            </p>
          )}
          {scan && terminal(scan.stage) && (
            <button
              type="button"
              onClick={() => setRetry((r) => r + 1)}
              className="mt-3 glass-secondary min-h-10 px-3 py-2 text-xs font-semibold text-neutral-300"
            >
              {t('Check latest scan')}
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">{t('Strategy candidates')}</h2>
          <p className="text-xs text-neutral-400">
            {t('{count} of {total} assessed candidates', {
              count: visibleCandidates.length,
              total: candidates.length,
            })}
          </p>
        </div>
        <p className="text-sm leading-relaxed text-neutral-300">
          {es
            ? 'El algoritmo selecciona y ordena los candidatos de una lista de empresas elegida por Caroni. '
            : 'An algorithm screens and ranks stocks from a list curated by Caroni. '}
          {demo
            ? es
              ? 'Repetir el análisis usa el mismo cierre histórico del 20 de diciembre de 2024. '
              : 'Each scan uses the same historical close from 20 December 2024. '
            : es
              ? 'El análisis se actualiza a diario. '
              : 'The scan refreshes daily. '}
          {es
            ? 'Primero exige una capitalización de al menos 10.000 millones de USD y una caída mínima del 15 % desde el máximo de 52 semanas. Analiza hasta 20 de las mayores caídas, excluye los incumplimientos conocidos y ordena por estado de verificación y luego por puntos.'
            : 'Stocks need a market cap of at least $10B and a drop of at least 15% from the 52-week high. The scanner assesses up to 20 of the largest drops, removes known failures and ranks by verification status, then points.'}
        </p>
        {demo && (
          <ResearchIdeas
            rows={rows}
            busy={busy}
            queue={queue}
            setQueue={setQueue}
            horizons={horizons}
          />
        )}
        {candidates.length ? (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {visibleCandidates.map((row, i) => (
              <Opportunity
                key={row.symbol}
                row={row}
                index={i}
                horizon={
                  demo &&
                  !queue?.manager &&
                  horizons[queue?.ideas.find((item) => item.symbol === row.symbol)?.horizon]
                }
                onViewReport={onViewReport}
                onLogPosition={onLogPosition}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-brand-line bg-brand-panel p-6 text-center">
            <p className="font-semibold">
              {busy ? t('Finding opportunities…') : t('No assessed candidates yet')}
            </p>
            <p className="mt-1 text-sm text-neutral-400">
              {busy
                ? t('The scanner is checking market data before ranking companies.')
                : t(
                    'No analysed company passed the known mandatory checks, or data was unavailable.',
                  )}
            </p>
          </div>
        )}
        <p className="text-xs text-brand-muted">
          {demo && (
            <a
              className="underline text-brand-emerald-soft mr-2"
              href="https://www.kaggle.com/datasets/andrewmvd/sp-500-stocks/versions/1022"
              target="_blank"
              rel="noopener noreferrer"
            >
              Larxel · 2024-12-20 ↗
            </a>
          )}
          {demo
            ? t('Ranked on available historical indicators only.')
            : t('Ranked by earned alignment points among companies without a known failed gate.')}
          {' ' + t('Institutional ownership remains unverified.') + ' '}
          {extra.length > 0 &&
            t('{count} price candidates have not been fully analysed.', { count: extra.length }) +
              ' '}
          {failed > 0 && t('{count} analysed companies failed known gates.', { count: failed }) + ' '}
          {t('No candidate count, recovery or return is guaranteed.')}
        </p>
        {rows.length > 0 && (
          <details className="rounded-xl border border-brand-line bg-brand-panel p-5">
            <summary className="cursor-pointer font-semibold text-sm">
              {t('Coverage & exclusions ·') + ' '}
              {unavailable}
              {' ' + t('unavailable')}
            </summary>
            <div className="mt-3 divide-y divide-brand-line">
              {rows.map((row) => (
                <div
                  key={row.symbol}
                  className="flex items-start justify-between gap-3 py-2.5 text-xs"
                >
                  <strong className="shrink-0">{row.symbol}</strong>
                  <span className="text-right text-neutral-400">{reason(row.reason)}</span>
                </div>
              ))}
            </div>
          </details>
        )}
      </div>
    </section>
  )
}
