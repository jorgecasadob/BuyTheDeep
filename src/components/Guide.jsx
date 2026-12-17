/**
 * User guide
 *
 * Explains the swing-research philosophy, provisional scanner criteria, company analysis and
 * manual trading-log workflow. Shortcuts navigate to the corresponding existing views.
 */

import { useLanguage } from '../lib/language-context.js'

// Reusable workflow card with a shortcut to the corresponding application section.
function GuideStep({ number, title, action, onOpen, children }) {
  return (
    <article className="flex min-w-0 flex-1 flex-col rounded-2xl border border-brand-line bg-brand-panel p-5 sm:p-6">
      <div className="flex items-center gap-3">
        <span
          className="flex size-9 shrink-0 items-center justify-center rounded-full border border-brand-gold/30 bg-brand-gold-wash text-sm font-bold text-brand-gold-soft"
          aria-hidden="true"
        >
          {number}
        </span>
        <h3 className="text-lg font-semibold">{title}</h3>
      </div>
      <div className="mt-4 flex-1 space-y-3 text-sm leading-relaxed text-neutral-300">
        {children}
      </div>
      <button
        type="button"
        className="glass-secondary mt-5 min-h-11 self-start px-4 py-2 text-sm font-semibold text-brand-emerald-soft"
        onClick={onOpen}
      >
        {action}
      </button>
    </article>
  )
}

export default function Guide({ demo = false, onNavigate }) {
  const { t, language } = useLanguage()
  const cfdUrl = `https://www.cnmv.es/portal/inversor/cfd?lang=${language === 'es' ? 'es' : 'en'}`
  return (
    <div className="mt-6 space-y-6">
      <section
        aria-labelledby="guide-philosophy"
        className="rounded-2xl border border-brand-gold/30 bg-linear-to-br from-brand-panel to-brand-intro-end p-5 shadow-brand-intro sm:p-7"
      >
        <h2
          id="guide-philosophy"
          className="text-2xl font-bold tracking-tight text-brand-emerald-soft sm:text-3xl"
        >
          {t('Buy low. Sell high.')}
        </h2>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-neutral-200 sm:text-base">
          {t(
            'Buy the Deep looks for potential rebounds in large, established companies. The idea is to find a price drop without confusing it with a failing business.',
          )}
        </p>
        <p className="mt-3 text-sm font-semibold text-brand-gold-soft">
          {t('Buy stocks in trouble, not companies in trouble.')}
        </p>
      </section>

      <section
        aria-labelledby="guide-swing"
        className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]"
      >
        <div className="rounded-2xl border border-brand-line bg-brand-panel p-5 sm:p-6">
          <h2 id="guide-swing" className="text-lg font-semibold">
            {t('A swing-trading mindset')}
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-neutral-300">
            {t(
              'Our focus is on price recoveries over days, weeks or months, rather than holding every stock for years. Long-term investing is possible too, but the Trading Log is built around recording completed decisions and learning from them.',
            )}
          </p>
          <p className="mt-3 text-sm leading-relaxed text-neutral-300">
            {t(
              'You set your own exit plan: a 10%, 15%, 20% or even 50% gain may be a personal target, never a promised return. Decide in advance what would invalidate your investment idea and be prepared to exit at a loss.',
            )}
          </p>
          <div className="mt-4 rounded-xl border border-brand-line bg-neutral-950 p-4">
            <p className="text-xs font-semibold text-brand-muted">
              {t('Illustrative example, before fees and taxes')}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div className="min-w-0">
                <p className="text-xs text-neutral-400">{t('$100 to $115')}</p>
                <p className="mt-1 text-xl font-bold tabular-nums text-brand-emerald-soft">+15%</p>
              </div>
              <div className="min-w-0 border-l border-brand-line pl-3">
                <p className="text-xs text-neutral-400">{t('$100 to $85')}</p>
                <p className="mt-1 text-xl font-bold tabular-nums text-rose-400">−15%</p>
              </div>
            </div>
          </div>
        </div>
        <section
          aria-labelledby="guide-no-leverage"
          className="rounded-2xl border border-brand-gold/30 bg-brand-panel p-5 sm:p-6"
        >
          <h2 id="guide-no-leverage" className="text-lg font-semibold text-brand-gold-soft">
            {t('Real shares. No leverage. No CFDs.')}
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-neutral-300">
            {t(
              'Our method is designed for buying fully paid shares through your own broker, without borrowed money, margin or leveraged products. CFDs are contracts on price movements, not ownership of shares, and leverage magnifies gains and losses.',
            )}
          </p>
          <p className="mt-3 text-sm leading-relaxed text-neutral-300">
            {t(
              'We do not encourage CFDs or any form of leverage. Even when buying shares outright, you can lose your entire investment. Buy the Deep is a research and record-keeping tool; it does not place or manage orders.',
            )}
          </p>
          <a
            href={cfdUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex min-h-11 items-center text-xs font-medium text-brand-emerald-soft underline underline-offset-4"
          >
            {t('CNMV — learn about CFD risks')}
          </a>
        </section>
      </section>

      <section aria-labelledby="guide-workflow">
        <h2 id="guide-workflow" className="text-xl font-semibold">
          {t('How to use the app')}
        </h2>
        <ol className="mt-4 grid list-none gap-4 lg:grid-cols-3">
          <li className="flex min-w-0 flex-col">
            <GuideStep
              number={1}
              title={t('Find opportunities')}
              action={t('Open scanner')}
              onOpen={() => onNavigate('scanner')}
            >
              <p>
                {t(
                  'The scanner checks a curated universe of large US-listed companies, not the entire S&P 500 or Nasdaq. It starts with a market cap of at least $10 billion and a price at least 15% below the 52-week high.',
                )}
              </p>
              <p>
                {t(
                  'We assess up to 20 of the largest drawdowns and rank candidates with no known failed mandatory checks by strategy alignment. Top 10 and Top 20 set how many results you see; there may be fewer.',
                )}
              </p>
              <p>
                {t(
                  'Provisional means that checks or data are missing, including institutional ownership at present. The score is not a buy signal, a probability of success or a forecast.',
                )}
              </p>
            </GuideStep>
          </li>
          <li className="flex min-w-0 flex-col">
            <GuideStep
              number={2}
              title={t('Research the company')}
              action={t('Open research')}
              onOpen={() => onNavigate('research')}
            >
              <p>
                {t(
                  'Open a result using Research, or enter a ticker and select Analyse stock. Look at the long-term price chart and the reported financial history (up to five fiscal years, where available).',
                )}
              </p>
              <p>
                {t(
                  "Compare the current P/E (price relative to earnings) with the company's own history. EMA21 shows price relative to the recent trend; ATR14 measures price volatility. Check profit, cash flow and debt to assess financial health.",
                )}
              </p>
              <p>
                {t(
                  'Find out why the price fell. A discount to a past high does not establish fair value or guarantee a recovery. Consider whether the business and your original assumptions remain sound.',
                )}
              </p>
            </GuideStep>
          </li>
          <li className="flex min-w-0 flex-col">
            <GuideStep
              number={3}
              title={t('Keep a trading log')}
              action={t('Open trading log')}
              onOpen={() => onNavigate('log')}
            >
              <p>
                {t(
                  'If you independently decide to open a position, record its ticker and opening date using Log position or the Trading Log. No investment amount or broker connection is required.',
                )}
              </p>
              <p>
                {t(
                  'When you close, record the closing date and actual percentage return, including losses or break-even results. The dashboard shows average reported returns, win rate and holding periods, with month and year filters.',
                )}
              </p>
              <p>
                {t(
                  'Practice trades and actual trades stay separate. Results are self-reported, not broker-verified, and the average return is not an amount-weighted portfolio ROI.',
                )}
              </p>
            </GuideStep>
          </li>
        </ol>
      </section>
      {demo && (
        <aside
          role="note"
          className="rounded-xl border border-amber-700/60 bg-amber-950/30 p-4 text-sm leading-relaxed text-amber-200"
        >
          <strong>{t('During the beta:')}</strong>{' '}
          {t(
            'Use the fictional companies to practise this workflow. Their prices and financials are generated examples, not market information or trading ideas. Log these examples as practice positions.',
          )}
        </aside>
      )}
      <p className="text-xs leading-relaxed text-brand-muted">
        {t(
          'This is our research philosophy, not personalised investment advice. The screening rules are provisional and have not been validated by a backtest. You are responsible for your own investment decisions.',
        )}
      </p>
    </div>
  )
}
