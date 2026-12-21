/**
 * User guide
 *
 * Explains scanner controls, research navigation and the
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
  const es = language === 'es'
  return (
    <div className="mt-6 space-y-6">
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
              <p>{t('Enter a ticker, such as NVDA, and choose one option.')}</p>
              <dl className="space-y-3">
                <div>
                  <dt className="font-semibold text-brand-emerald-soft">{t('Get quote')}</dt>
                  <dd>
                    {t(
                      'For a quick check, see the price, daily change, trading volume, market cap and how far the price is from its 52-week high and low.',
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-brand-emerald-soft">{t('Analyse stock')}</dt>
                  <dd>
                    {t(
                      'Includes the quote, so you can go straight here. Explore the price chart, trend (EMA 21), volatility (ATR 14) and strategy score. When available, you can also compare financial results across up to five fiscal years.',
                    )}
                  </dd>
                </div>
              </dl>
              <p>
                {t(
                  'Opening a scanner result takes you straight to the analysis. Either option lets you copy the ticker to your trading log.',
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
                {es
                  ? 'Añade un objetivo opcional o edítalo en la posición abierta. El resumen da el mismo peso a cada posición con objetivo.'
                  : 'Enter an optional target or edit it on the open position. The summary weights each position with a target equally.'}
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
          {[
            [
              'Crypto',
              'Cripto',
              'crypto',
              'Choose 30, 90 or 365 days. Tap the chart or use the arrow keys to inspect a simulated daily close.',
              'Elige 30, 90 o 365 días. Toca el gráfico o usa las flechas para consultar un cierre diario simulado.',
            ],
            [
              'Caroni Trading',
              'Caroni Trading',
              'board',
              'View published positions and their opening dates. Refresh to see the latest list.',
              'Consulta las posiciones publicadas y sus fechas de apertura. Pulsa Actualizar cartera para ver los últimos cambios.',
            ],
            [
              'Support',
              'Soporte',
              'support',
              'Choose a topic, review the draft in your email app and press Send.',
              'Elige un tema, revisa el borrador en tu aplicación de correo y pulsa Enviar.',
            ],
          ].map(([en, title, tab, body, copy], i) => (
            <li className="flex min-w-0 flex-col" key={tab}>
              <GuideStep
                number={4 + i}
                title={es ? title : en}
                action={(es ? 'Ir a ' : 'Go to ') + (es ? title : en)}
                onOpen={() => onNavigate(tab)}
              >
                <p>{es ? copy : body}</p>
              </GuideStep>
            </li>
          ))}
        </ol>
      </section>
      {demo && (
        <aside
          role="note"
          className="rounded-xl border border-brand-line bg-brand-panel p-4 text-sm leading-relaxed text-neutral-300"
        >
          <strong>{t('During the beta:')}</strong>{' '}
          {t(
            'The scanner uses historical stock prices from 20 December 2024. Unavailable financial checks stay incomplete. Trades opened from these cards are for practice.',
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
