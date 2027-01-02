/**
 * Application shell and dashboard
 *
 * Coordinates navigation, selected stock research and draft trading-log entries. The feature
 * components own their own data and forms.
 */

import { useLanguage } from './lib/language-context.js'
import { LanguageSwitch } from './components/Language.jsx'
import { ThemeSwitch } from './components/Theme.jsx'
import Reviews from './components/Reviews.jsx'
import MarketSnapshot from './components/MarketSnapshot.jsx'
import NewsRibbon from './components/NewsRibbon.jsx'
import Brand from './components/Brand.jsx'
import BetaPrivacy from './components/BetaPrivacy.jsx'
import { RiskDisclosureLink } from './components/RiskDisclosure.jsx'
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import OpportunityScanner from './components/OpportunityScanner.jsx'
import CompanyAnalysis from './components/CompanyAnalysis.jsx'
import QuoteTest from './components/QuoteTest.jsx'
import { Subscription, Tip } from './components/Premium.jsx'
import Metric from './components/Metric.jsx'

// Load secondary pages only when they are opened.
const Learn = lazy(() => import('./components/Learn.jsx'))
const Board = lazy(() => import('./components/Board.jsx'))
const Crypto = lazy(() => import('./components/Crypto.jsx'))
const AccountSettings = lazy(() => import('./components/AccountSettings.jsx'))
const TradingLog = lazy(() => import('./components/TradingLog.jsx'))
const Guide = lazy(() => import('./components/Guide.jsx'))
const Support = lazy(() => import('./components/Support.jsx'))

// Small line icons accompany the translated labels at every screen size.
const sectionIcons = {
  scanner: 'M3 8V4h4m10 0h4v4M3 16v4h4m10 0h4v-4M3 13h5l3-5 3 8 2-3h5',
  research: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6M7 12l3-4 2 2 2-2',
  log: 'M6 3h13v18H6zM4 7h4M4 12h4M4 17h4M11 8h5m-5 4h4',
  learn: 'M2 9l10-6 10 6-10 5-10-5M6 12v5l6 4 6-4v-5M22 9v8',
  board: 'M10.5 3.5a9 9 0 1 0 10 10h-10zM14 2v8h8a9 9 0 0 0-8-8z',
  crypto: 'M4 12a8 8 0 1 1 16 0 8 8 0 1 1-16 0M12 8l3 4-3 4-3-4z',
  guide: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  support: 'M3 14v-2a9 9 0 0 1 18 0v5q0 4-6 4h-3M3 12h4v6H5q-2 0-2-2zM21 12h-4v6h3',
}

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
  const { t, locale, errorText, language } = useLanguage()
  const es = language === 'es'
  const demo = account?.dataMode === 'demo'
  const accountMenu = useRef(null)

  // The account panel is in flow so it never covers the sticky navigation.
  // Dismiss after a complete pointer gesture, not while its target can still move.
  useEffect(() => {
    const menu = accountMenu.current
    if (!menu) return
    let pointerActive = false
    function beginPointer() {
      pointerActive = true
    }
    function endPointer() {
      pointerActive = false
    }
    function dismissOutside(event) {
      if (menu.open && !menu.contains(event.target)) menu.open = false
    }
    function dismissOnFocus(event) {
      if (!pointerActive) dismissOutside(event)
    }
    function dismissOnEscape(event) {
      if (event.key !== 'Escape' || !menu.open) return
      menu.open = false
      menu.querySelector('summary').focus()
    }
    document.addEventListener('pointerdown', beginPointer, true)
    document.addEventListener('pointerup', endPointer, true)
    document.addEventListener('pointercancel', endPointer, true)
    document.addEventListener('click', dismissOutside, true)
    document.addEventListener('focusin', dismissOnFocus, true)
    document.addEventListener('keydown', dismissOnEscape)
    return () => {
      document.removeEventListener('pointerdown', beginPointer, true)
      document.removeEventListener('pointerup', endPointer, true)
      document.removeEventListener('pointercancel', endPointer, true)
      document.removeEventListener('click', dismissOutside, true)
      document.removeEventListener('focusin', dismissOnFocus, true)
      document.removeEventListener('keydown', dismissOnEscape)
    }
  }, [account?.id])

  // Dashboard state: provider status, navigation, current report and journal draft.
  const [results, setResults] = useState({})
  const [status, setStatus] = useState('Unverified')
  const [lastUpdated, setLastUpdated] = useState(null)
  const [route, setRoute] = useState(() => ({
    tab:
      account?.tipsEnabled && new URLSearchParams(location.search).has('tip')
        ? 'support'
        : account?.premium && new URLSearchParams(location.search).has('billing')
          ? 'account'
          : 'scanner',
    lesson: null,
  }))
  const initialRoute = useRef(route.tab)
  const activeTab = route.tab
  const [quotesOpen, setQuotesOpen] = useState(false)
  const [researchVisit, setResearchVisit] = useState(0)
  const [selectedTicker, setSelectedTicker] = useState(demo ? 'NVDA' : 'AAPL')
  const [report, setReport] = useState(null)
  const [logDraft, setLogDraft] = useState(null)
  // Leave Supabase's URL fragments alone. History holds section names only,
  // never credentials, reports, trade drafts or account details.
  useEffect(() => {
    const { history } = window
    const previousScrollMode = history.scrollRestoration
    history.scrollRestoration = 'manual'
    // A fresh dashboard still opens on Scanner, including after a new sign-in.
    const url = new URL(window.location.href)
    url.searchParams.delete('billing')
    url.searchParams.delete('tip')
    history.replaceState(
      { ...history.state, buyDeep: { tab: initialRoute.current, lesson: null } },
      '',
      url,
    )
    function restore(event) {
      const entry = event.state?.buyDeep
      if (!entry || !(Object.hasOwn(sectionIcons, entry.tab) || entry.tab === 'account')) return
      if (accountMenu.current) accountMenu.current.open = false
      setQuotesOpen(false)
      setRoute(entry)
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
    window.addEventListener('popstate', restore)
    return () => {
      window.removeEventListener('popstate', restore)
      history.scrollRestoration = previousScrollMode
    }
  }, [])

  function switchTab(tab, lesson = null) {
    if (tab === activeTab && lesson === route.lesson) {
      window.scrollTo({ top: 0, behavior: 'auto' })
      return
    }
    const next = { tab, lesson }
    window.history.pushState({ buyDeep: next }, '')
    setQuotesOpen(false)
    setRoute(next)
    window.scrollTo({ top: 0, behavior: 'auto' })
  }
  function goHome() {
    if (activeTab !== 'scanner') return switchTab('scanner')
    setQuotesOpen(false)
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
    // Reopen a fresh form even when returning to the same scanner result.
    setResearchVisit((n) => n + 1)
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
    <div className="dashboard min-h-dvh bg-brand-base text-neutral-100">
      <header className="relative z-30 border-b border-brand-line bg-brand-base">
        <div className="mx-auto flex max-w-6xl flex-wrap items-start justify-between gap-x-4 gap-y-3 px-4 py-4 sm:px-8 sm:py-5">
          <Brand onHome={goHome} homeLabel={t('Buy the Deep — Back to home')} />
          <div className="ml-auto flex min-w-0 flex-wrap items-start justify-end gap-2 sm:gap-4">
            <LanguageSwitch />
            <ThemeSwitch />
            <div
              className={`hidden items-center gap-2 text-xs sm:flex ${demo ? 'text-neutral-300' : status === 'Connected' ? 'text-brand-emerald-soft' : status === 'Error' ? 'text-rose-300' : 'text-amber-300'}`}
              role="status"
            >
              <span className="size-2 rounded-full bg-current" aria-hidden="true" />
              {demo
                ? t('Historical preview')
                : status === 'Connected'
                  ? t('Provider connected')
                  : status === 'Error'
                    ? t('Request failed')
                    : t('Provider unverified')}
            </div>
            {account && (
              <details ref={accountMenu} className="account-menu min-w-0 max-w-full">
                <summary className="glass-secondary ml-auto w-fit max-w-[150px] sm:max-w-[220px] cursor-pointer list-none truncate px-4 py-2.5 text-xs font-semibold text-neutral-200 [&::-webkit-details-marker]:hidden">
                  @{account.username}{' '}
                  <span aria-hidden="true" className="ml-1 text-brand-gold">
                    ▾
                  </span>
                </summary>
                <div className="mt-2 w-64 max-w-[80vw] space-y-3 rounded-xl border border-neutral-700 bg-brand-panel p-4 shadow-xl">
                  <div>
                    <p className="break-words text-sm font-bold">
                      {account.firstName} {account.lastName}
                    </p>
                    <p className="mt-1 break-all text-xs text-neutral-400">{account.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      accountMenu.current.open = false
                      switchTab('account')
                    }}
                    className="glass-secondary min-h-11 w-full px-3 py-2 text-sm font-medium"
                  >
                    {t('Account settings')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      accountMenu.current.open = false
                      onSignOut()
                    }}
                    className="glass-secondary min-h-11 w-full px-3 py-2 text-sm font-medium"
                  >
                    {t('Sign out')}
                  </button>
                </div>
              </details>
            )}
          </div>
        </div>
        {logoutError && (
          <p role="alert" className="text-xs text-rose-300">
            {errorText(logoutError)}
          </p>
        )}
      </header>
      <main className="mx-auto max-w-6xl px-4 py-5 sm:px-8 sm:py-8">
        {/* Keep all section destinations in reach while reading or scrolling. */}
        <nav
          aria-label={t('Buy the Deep sections')}
          className="section-tabs mb-5 gap-1 rounded-2xl border border-brand-line p-1"
        >
          {[
            ['scanner', t('Scanner'), t('Scanner')],
            ['research', t('Research'), t('Research')],
            ['log', t('Trading log'), es ? 'Diario' : 'Journal'],
            ['crypto', t('Crypto'), t('Crypto')],
            ['board', 'Caroni Trading', 'Caroni'],
            ['learn', es ? 'Aprende' : 'Learn', es ? 'Aprende' : 'Learn'],
            ['guide', t('User guide'), es ? 'Guía' : 'Guide'],
            ['support', t('Support'), t('Support')],
          ].map(([tab, label, shortLabel]) => (
            <button
              key={tab}
              type="button"
              aria-label={label}
              aria-current={activeTab === tab ? 'page' : undefined}
              onClick={() => switchTab(tab)}
              className="glass-segment min-h-11 px-1 py-2.5 text-xs font-semibold text-neutral-300 sm:text-sm"
            >
              <svg
                aria-hidden="true"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d={sectionIcons[tab]} />
              </svg>
              <span className="section-tab-full">{label}</span>
              <span className="section-tab-short">{shortLabel}</span>
            </button>
          ))}
        </nav>
        {account?.reviewer && <Reviews key={account.id} />}
        {demo && (
          <div role="note" className="demo-note mb-5 rounded-xl border px-4 py-3 text-sm">
            <svg
              aria-hidden="true"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M12 11v5m0-9v.3" />
            </svg>
            <div>
              <strong>
                {quotesOpen
                  ? t('TradingView quotes may be delayed.')
                  : account.betaMode === 'local'
                    ? t('Historical practice · 20 Dec 2024')
                    : account.betaMode === 'invited'
                      ? t('Historical beta · 20 Dec 2024')
                      : t('Historical preview · 20 Dec 2024')}
              </strong>
              {' ' +
                (quotesOpen
                  ? t(
                      'These quotes are separate from the historical scanner and crypto simulations.',
                    )
                  : t(
                      'Stock figures are frozen at the historical close. Crypto practice prices are simulated.',
                    ))}
            </div>
          </div>
        )}
        <section aria-labelledby="scanner-title">
          <h1 id="scanner-title" className="text-3xl font-semibold tracking-tight sm:text-4xl">
            {activeTab === 'learn'
              ? es
                ? 'Aprende a invertir'
                : 'Investing basics'
              : activeTab === 'board'
                ? es
                  ? 'Cartera de Caroni Trading'
                  : 'Caroni Trading holdings'
                : activeTab === 'crypto'
                  ? t('Crypto overview')
                  : activeTab === 'scanner'
                    ? t('Opportunity scanner')
                    : activeTab === 'research'
                      ? t('Company research')
                      : activeTab === 'log'
                        ? t('Trading log')
                        : activeTab === 'guide'
                          ? t('User guide')
                          : activeTab === 'support'
                            ? t('Support')
                            : t('Account settings')}
          </h1>
          <p className="mt-2 text-sm text-neutral-400">
            {activeTab === 'learn'
              ? es
                ? 'De tu primera acción a una cartera a largo plazo.'
                : 'From a first share to a long-term portfolio.'
              : activeTab === 'board'
                ? es
                  ? 'Posiciones abiertas declaradas · Sin verificación del bróker'
                  : 'Self-reported open positions · No broker verification'
                : activeTab === 'crypto'
                  ? t('Simulated prices · USD · For practice only')
                  : activeTab === 'account'
                    ? t('Manage your personal information and email')
                    : activeTab === 'log'
                      ? t('Your investment decisions and reported outcomes')
                      : activeTab === 'guide'
                        ? es
                          ? 'Pasos y accesos directos para usar cada pantalla.'
                          : 'Step-by-step instructions and shortcuts for each screen.'
                        : activeTab === 'support'
                          ? t('Questions, issues and ideas.')
                          : demo
                            ? quotesOpen && activeTab === 'scanner'
                              ? t('US stocks · Market snapshot')
                              : t('US equities · Historical close')
                            : t('US equities · Provisional research')}
          </p>
          {activeTab === 'learn' && (
            <Suspense fallback="…">
              <Learn
                reading={route.lesson}
                onOpen={(lesson) => switchTab('learn', lesson)}
                onBack={() => window.history.back()}
              />
            </Suspense>
          )}
          {activeTab === 'board' && (
            <Suspense fallback="…">
              <Board key={account.id} />
            </Suspense>
          )}
          {['research', 'crypto'].includes(activeTab) && <NewsRibbon />}
          {demo && activeTab === 'crypto' && (
            <MarketSnapshot
              open={quotesOpen}
              setOpen={setQuotesOpen}
              key={activeTab}
              crypto={activeTab === 'crypto'}
            />
          )}
          {activeTab === 'crypto' && (
            <Suspense fallback={<p role="status">…</p>}>
              <Crypto />
            </Suspense>
          )}
          {/* Keep scanner and research mounted to preserve their session state. */}
          <div hidden={activeTab !== 'scanner'}>
            <div className="strategy-card mt-5 grid gap-5 rounded-2xl border border-brand-gold/30 bg-linear-to-br from-brand-panel to-brand-intro-end p-5 shadow-brand-intro sm:p-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-center lg:gap-6">
              <p className="text-sm leading-relaxed text-neutral-200 sm:text-base">
                {t(
                  'We help you spot quality companies trading at a discount, explore their financials and track your investments. All while staying true to the timeless philosophy of buying low and selling high.',
                )}
              </p>
              <div className="strategy-quote border-t border-brand-gold/20 pt-4 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
                <p className="text-xs font-semibold text-brand-gold-soft">
                  {t('Our philosophy is simple:')}
                </p>
                <p className="mt-2 text-xl font-bold leading-tight tracking-tight text-brand-emerald-soft sm:text-2xl">
                  {t('Buy stocks in trouble, not companies in trouble.')}
                </p>
              </div>
            </div>
            <OpportunityScanner
              demo={demo}
              marketOpen={demo && quotesOpen}
              onViewReport={viewReport}
              onLogPosition={(quote) => logPosition(quote, 'scanner')}
              onConnection={onScannerConnection}
            >
              {activeTab === 'scanner' && (
                <>
                  <NewsRibbon />
                  {demo && (
                    <MarketSnapshot open={quotesOpen} setOpen={setQuotesOpen} crypto={false} />
                  )}
                </>
              )}
            </OpportunityScanner>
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
                key={researchVisit}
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
                  {t('Loading user guide…')}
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
              <Support onNavigate={switchTab} whatsappNumber={account.whatsappNumber} />
              {account.tipsEnabled && <Tip />}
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
              {account.premium && <Subscription plan={account.premium} />}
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
