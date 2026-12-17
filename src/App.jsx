/**
 * Application shell and dashboard
 *
 * Coordinates navigation, selected stock research and draft trading-log entries. The feature
 * components own their own data and forms.
 */

import { useLanguage } from './lib/language-context.js'
import { LanguageSwitch } from './components/Language.jsx'
import { ThemeSwitch } from './components/Theme.jsx'
import Brand from './components/Brand.jsx'
import BetaPrivacy from './components/BetaPrivacy.jsx'
import { RiskDisclosureLink } from './components/RiskDisclosure.jsx'
import { lazy, Suspense, useCallback, useState } from 'react'
import OpportunityScanner from './components/OpportunityScanner.jsx'
import CompanyAnalysis from './components/CompanyAnalysis.jsx'
import QuoteTest from './components/QuoteTest.jsx'
import Metric from './components/Metric.jsx'

// Load secondary pages only when they are opened.
const AccountSettings = lazy(() => import('./components/AccountSettings.jsx'))
const TradingLog = lazy(() => import('./components/TradingLog.jsx'))
const Guide = lazy(() => import('./components/Guide.jsx'))
const Support = lazy(() => import('./components/Support.jsx'))

// Research sidebar: display labels for the provisional screening criteria.
const criteria = [
  ['Market cap', '$10B+'],
  ['Valuation', 'Historical P/E comparison'],
  ['Price range', '52 weeks'],
  ['Trend', '21-day EMA'],
  ['Financial health', 'Profit, cash flow and debt'],
  ['Volatility', 'Price movement and risk'],
]

export default function App({ account, privacy, onSignOut, logoutError, onProfileSaved }) {
  const { t, locale, errorText } = useLanguage()
  const demo = account?.dataMode === 'demo'
  // Dashboard state: provider status, navigation, current report and journal draft.
  const [results, setResults] = useState({})
  const [status, setStatus] = useState('Unverified')
  const [lastUpdated, setLastUpdated] = useState(null)
  const [activeTab, setActiveTab] = useState('scanner')
  const [selectedTicker, setSelectedTicker] = useState(demo ? 'DEMO01' : 'AAPL')
  const [report, setReport] = useState(null)
  const [logDraft, setLogDraft] = useState(null)
  // Navigation and cross-view actions. Preserve the current app session when switching views.
  function switchTab(tab) {
    setActiveTab(tab)
    if (tab !== activeTab) window.scrollTo({ top: 0, behavior: 'auto' })
  }
  function goHome() {
    setActiveTab('scanner')
    window.scrollTo({ top: 0, behavior: 'auto' })
  }
  function logPosition(quote, origin) {
    setLogDraft({
      id: Date.now(),
      symbol: quote.symbol,
      practice: demo || quote.simulated === true,
      origin,
    })
    switchTab('log')
  }
  const onScannerConnection = useCallback(() => setStatus('Connected'), [])
  function viewReport(analysis) {
    setSelectedTicker(analysis.quote.symbol)
    setReport(analysis)
    onQuote(analysis.quote)
    switchTab('research')
  }
  // Update the session summary when a market response arrives.
  function onQuote(quote) {
    setResults((previous) => ({ ...previous, [quote.symbol]: true }))
    setLastUpdated(quote.retrievedAt)
    setStatus('Connected')
  }
  return (
    <div className="min-h-dvh bg-brand-base text-neutral-100">
      <header className="border-b border-brand-line bg-brand-base">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4 py-4 sm:px-8 sm:py-5">
          <Brand onHome={goHome} homeLabel={t('Buy the Deep — Back to home')} />
          <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2 sm:gap-4">
            <LanguageSwitch />
            <ThemeSwitch />
            <div
              className={`hidden items-center gap-2 text-xs sm:flex ${demo ? 'text-brand-gold' : status === 'Connected' ? 'text-brand-emerald-soft' : status === 'Error' ? 'text-rose-300' : 'text-amber-300'}`}
              role="status"
            >
              <span className="size-2 rounded-full bg-current" aria-hidden="true" />
              {demo
                ? t('Demo preview')
                : status === 'Connected'
                  ? t('Provider connected')
                  : status === 'Error'
                    ? t('Request failed')
                    : t('Provider unverified')}
            </div>
            {account && (
              <details className="relative">
                <summary className="glass-secondary max-w-[150px] sm:max-w-[220px] cursor-pointer list-none truncate px-4 py-2.5 text-xs font-semibold text-neutral-200 [&::-webkit-details-marker]:hidden">
                  @{account.username}{' '}
                  <span aria-hidden="true" className="ml-1 text-brand-gold">
                    ▾
                  </span>
                </summary>
                <div className="absolute right-0 z-10 mt-2 w-64 max-w-[80vw] space-y-3 rounded-xl border border-neutral-700 bg-brand-panel p-4 shadow-xl">
                  <div>
                    <p className="break-words text-sm font-bold">
                      {account.firstName} {account.lastName}
                    </p>
                    <p className="mt-1 break-all text-xs text-neutral-400">{account.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={(event) => {
                      event.currentTarget.closest('details').open = false
                      switchTab('account')
                    }}
                    className="glass-secondary min-h-11 w-full px-3 py-2 text-sm font-medium"
                  >
                    {t('Account settings')}
                  </button>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="glass-secondary min-h-11 w-full px-3 py-2 text-sm font-medium"
                  >
                    {t('Sign out')}
                  </button>
                  {logoutError && (
                    <p role="alert" className="text-xs text-rose-300">
                      {errorText(logoutError)}
                    </p>
                  )}
                </div>
              </details>
            )}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-9 sm:px-8 sm:py-12">
        {demo && (
          <div
            role="note"
            className="mb-6 rounded-xl border border-amber-700/60 bg-amber-950/30 px-4 py-3 text-sm text-amber-200"
          >
            <strong>
              {account.betaMode === 'invited'
                ? t('Private beta — fictional data.')
                : t('Owner-only demonstration.')}
            </strong>
            {' ' +
              t(
                'All companies, prices and financials are fictional. Live market data is disabled; do not use these examples for trading.',
              )}
          </div>
        )}
        <section aria-labelledby="scanner-title">
          <h1 id="scanner-title" className="text-3xl font-semibold tracking-tight sm:text-4xl">
            {activeTab === 'scanner'
              ? t('Opportunity scanner')
              : activeTab === 'research'
                ? t('Company research')
                : activeTab === 'log'
                  ? t('Trading log')
                  : activeTab === 'guide'
                    ? t('How to use Buy the Deep')
                    : activeTab === 'support'
                      ? t('Support')
                      : t('Account settings')}
          </h1>
          <p className="mt-2 text-sm text-neutral-400">
            {activeTab === 'account'
              ? t('Manage your personal information and email')
              : activeTab === 'log'
                ? t('Your investment decisions and reported outcomes')
                : activeTab === 'guide'
                  ? t('Our approach to finding, researching and recording opportunities.')
                  : activeTab === 'support'
                    ? t('Questions, issues and ideas.')
                    : demo
                      ? t('Fictional equities · Demonstration')
                      : t('US equities · Provisional research')}
          </p>
          {/* The strategy introduction belongs on the scanner home page only. */}
          {activeTab === 'scanner' && (
            <div className="mt-5 grid gap-5 rounded-2xl border border-brand-gold/30 bg-linear-to-br from-brand-panel to-brand-intro-end p-5 shadow-brand-intro sm:p-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-center lg:gap-6">
              <p className="text-sm leading-relaxed text-neutral-200 sm:text-base">
                {t(
                  'We help you spot quality companies trading at a discount, explore their financials and track your investments. All while staying true to the timeless philosophy of buying low and selling high.',
                )}
              </p>
              <div className="border-t border-brand-gold/20 pt-4 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
                <p className="text-xs font-semibold text-brand-gold-soft">
                  {t('Our philosophy is simple:')}
                </p>
                <p className="mt-2 text-xl font-bold leading-tight tracking-tight text-brand-emerald-soft sm:text-2xl">
                  {t('Buy stocks in trouble, not companies in trouble.')}
                </p>
              </div>
            </div>
          )}
          {/* Main navigation and persistent research views. */}
          <nav
            aria-label={t('Buy the Deep sections')}
            className="mt-5 grid grid-cols-6 gap-1 rounded-2xl border border-brand-line bg-neutral-950 p-1 min-[560px]:grid-cols-5 sm:inline-flex sm:rounded-full sm:gap-1"
          >
            {[
              ['scanner', t('Scanner')],
              ['research', t('Research')],
              ['log', t('Trading log')],
              ['guide', t('Guide')],
              ['support', t('Support')],
            ].map(([tab, label], index) => (
              <button
                key={tab}
                type="button"
                aria-current={activeTab === tab ? 'page' : undefined}
                onClick={() => switchTab(tab)}
                className={
                  'glass-segment min-h-11 px-1 py-2.5 text-xs font-semibold text-neutral-300 min-[560px]:col-span-1 sm:px-6 sm:text-sm ' +
                  (index < 3 ? 'col-span-2' : 'col-span-3')
                }
              >
                {label}
              </button>
            ))}
          </nav>
          {/* Keep scanner and research mounted to preserve their session state. */}
          <div hidden={activeTab !== 'scanner'}>
            <OpportunityScanner
              demo={demo}
              onViewReport={viewReport}
              onLogPosition={(quote) => logPosition(quote, 'scanner')}
              onConnection={onScannerConnection}
            />
          </div>
          <div hidden={activeTab !== 'research'}>
            <dl className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Metric
                label={t('Quotes checked')}
                value={String(Object.keys(results).length)}
                note={t('This session')}
              />
              <Metric label={t('Strategy matches')} value="—" note={t('Full screening pending')} />
              <Metric
                label={t('Last retrieved')}
                value={
                  lastUpdated
                    ? new Date(lastUpdated).toLocaleTimeString(locale, {
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : '—'
                }
                note={lastUpdated ? t('Provider response') : t('No market snapshot')}
              />
            </dl>
            <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
              <QuoteTest
                demo={demo}
                key={selectedTicker}
                initialSymbol={selectedTicker}
                onQuote={onQuote}
                onFailure={() => setStatus('Error')}
                onAnalysis={setReport}
                onLogPosition={(quote) => logPosition(quote, 'research')}
                onClearAnalysis={() => setReport(null)}
              />
              <section
                aria-labelledby="criteria-title"
                className="rounded-xl border border-brand-line bg-brand-panel"
              >
                <div className="border-b border-brand-line px-5 py-4">
                  <h2 id="criteria-title" className="font-semibold">
                    {t('Strategy criteria')}
                  </h2>
                </div>
                <dl className="divide-y divide-brand-line px-5">
                  {[
                    ...criteria,
                    ...(Number.isFinite(report?.metrics?.sharesOwned)
                      ? [['Institutional ownership', '> 50%']]
                      : []),
                  ].map(([label, value]) => (
                    <div
                      key={label}
                      className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-3 text-sm"
                    >
                      <dt className="text-neutral-400">{t(label)}</dt>
                      <dd className="font-medium text-neutral-200">{t(value)}</dd>
                    </div>
                  ))}
                </dl>
                <p className="px-5 pb-4 pt-2 text-xs text-brand-muted">
                  {t('Provisional thresholds · pending validation and backtest.')}
                </p>
              </section>
            </div>
            {report && (
              <CompanyAnalysis
                report={report}
                onLogPosition={(quote) => logPosition(quote, 'research')}
              />
            )}
          </div>
          {/* Secondary views load on demand; the account and journal retain data in Supabase. */}
          {activeTab === 'guide' && (
            <Suspense
              fallback={
                <p role="status" className="mt-6 text-sm text-neutral-400">
                  {t('Loading guide…')}
                </p>
              }
            >
              <Guide demo={demo} onNavigate={switchTab} />
            </Suspense>
          )}
          {activeTab === 'support' && (
            <Suspense
              fallback={
                <p role="status" className="mt-6 text-sm text-neutral-400">
                  {t('Loading support…')}
                </p>
              }
            >
              <Support onNavigate={switchTab} />
            </Suspense>
          )}
          {activeTab === 'account' && (
            <Suspense
              fallback={
                <p role="status" className="mt-6 text-sm text-neutral-400">
                  {t('Loading account settings…')}
                </p>
              }
            >
              <AccountSettings key={account.id} account={account} onProfileSaved={onProfileSaved} />
            </Suspense>
          )}
          {activeTab === 'log' && (
            <Suspense
              fallback={
                <p role="status" className="mt-6 text-sm text-neutral-400">
                  {t('Loading Trading Log…')}
                </p>
              }
            >
              <TradingLog
                account={account}
                demo={demo}
                draft={logDraft}
                onClearDraft={() => setLogDraft(null)}
              />
            </Suspense>
          )}
        </section>
        {/* Persistent risk, privacy and support links. */}
        <footer className="mt-9 space-y-3 border-t border-brand-line pt-4 text-xs leading-relaxed text-neutral-400">
          <p>
            {t(
              'Capital at risk · Research only, not personalised investment advice · No guaranteed returns.',
            )}
          </p>
          <RiskDisclosureLink acceptedAt={account.riskDisclosure.acceptedAt} />
          <BetaPrivacy privacy={privacy} />
          <button
            type="button"
            onClick={() => switchTab('support')}
            className="inline-flex min-h-11 items-center glass-secondary px-4 font-semibold text-brand-emerald-soft"
          >
            {t('Contact support')}
          </button>
        </footer>
      </main>
    </div>
  )
}
