import { useState } from 'react'
import { useLanguage } from '../lib/language-context.js'
import { useTheme } from '../lib/theme-context.js'

// Third-party quotes load only on request and never enter the practice calculations.
const stocks = [
  'NASDAQ:NVDA',
  'NASDAQ:MSFT',
  'NASDAQ:AAPL',
  'NASDAQ:INTC',
  'NYSE:NKE',
  'NYSE:CAT',
  'NASDAQ:AMZN',
  'NASDAQ:GOOGL',
  'NASDAQ:META',
  'NASDAQ:AMD',
  'NASDAQ:AVGO',
  'NYSE:JPM',
  'NYSE:V',
  'NYSE:KO',
  'NYSE:DIS',
  'NYSE:JNJ',
  'NYSE:XOM',
  'NASDAQ:COST',
  'NASDAQ:TSLA',
  'NASDAQ:NFLX',
]

// TradingView owns the price and chart inside each frame. Keep practice scores out of this view.
function QuoteCard({ symbol, locale, theme }) {
  const ticker = symbol.split(':')[1]
  const settings = {
    symbol,
    colorTheme: theme,
    dateRange: '12M',
    autosize: true,
    width: '100%',
    height: '100%',
    isTransparent: true,
    utm_source: window.location.hostname,
    utm_medium: 'widget_new',
    utm_campaign: 'mini-symbol-overview',
  }
  const url =
    'https://www.tradingview-widget.com/embed-widget/mini-symbol-overview/?locale=' +
    locale +
    '#' +
    encodeURIComponent(JSON.stringify(settings))
  return (
    <article
      aria-label={ticker}
      className="min-w-0 rounded-xl border border-brand-line bg-brand-panel p-3"
    >
      <iframe
        key={url}
        title={ticker + (locale === 'es' ? ' · Cotización y gráfico' : ' · Price and chart')}
        src={url}
        referrerPolicy="no-referrer"
        loading="lazy"
        className="block h-[220px] w-full border-0"
        sandbox="allow-same-origin allow-scripts allow-popups allow-popups-to-escape-sandbox"
      />
      <div className="tradingview-widget-copyright mt-2 text-center text-xs text-brand-muted">
        <a
          className="text-brand-emerald-soft underline"
          href={
            'https://www.tradingview.com/symbols/' +
            symbol.replace(':', '-') +
            '/?utm_source=' +
            settings.utm_source +
            '&utm_medium=widget_new&utm_campaign=mini-symbol-overview'
          }
          target="_blank"
          rel="noopener noreferrer nofollow"
        >
          <span className="blue-text">{ticker} ↗</span>
        </a>
        <span className="trademark">{locale === 'es' ? ' en TradingView' : ' by TradingView'}</span>
      </div>
    </article>
  )
}

export default function MarketSnapshot({ crypto, open, setOpen }) {
  const [count, setCount] = useState(10)
  const { language } = useLanguage()
  const { theme } = useTheme()
  const es = language === 'es'
  const title = es ? 'Panorama del mercado' : 'Market snapshot'
  // Use only fixed public symbols. Never pass the current page URL or account details.
  const symbols = crypto
    ? ['COINBASE:BTCUSD', 'COINBASE:ETHUSD', 'COINBASE:SOLUSD', 'COINBASE:XRPUSD']
    : stocks.slice(0, count)
  const name = crypto ? (es ? 'Criptomonedas' : 'Crypto') : es ? 'Acciones de EE. UU.' : 'US stocks'
  const settings = {
    colorTheme: theme,
    width: '100%',
    height: '100%',
    showSymbolLogo: true,
    symbolsGroups: [{ name, symbols: symbols.map((name) => ({ name })) }],
    utm_source: open ? window.location.hostname : '',
    utm_medium: 'widget_new',
    utm_campaign: 'market-quotes',
  }
  const url =
    'https://www.tradingview-widget.com/embed-widget/market-quotes/?locale=' +
    (es ? 'es' : 'en') +
    '#' +
    encodeURIComponent(JSON.stringify(settings))
  return (
    <section
      aria-label={title}
      className="mt-4 rounded-2xl border border-brand-line bg-brand-panel p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-auto basis-72">
          <h2 className="text-lg font-bold">{title} · TradingView</h2>
          <p className="text-sm text-brand-muted mt-1">
            {es
              ? 'Cotizaciones reales con posible retraso. El buscador usa una muestra histórica independiente. Al abrir el panel, TradingView recibe tu IP y puede usar cookies.'
              : 'Real quotes may be delayed. The scanner uses a separate historical dataset. TradingView receives your IP address and may use cookies when you open the panel.'}
          </p>
        </div>
        <button
          type="button"
          className="glass-secondary min-h-11 px-4 py-2 text-sm font-semibold"
          aria-expanded={open}
          aria-controls="quote-panel"
          onClick={() => setOpen(!open)}
        >
          {open
            ? es
              ? 'Ocultar cotizaciones'
              : 'Hide quotes'
            : es
              ? 'Ver cotizaciones reales'
              : 'Show real quotes'}
        </button>
      </div>
      <div id="quote-panel" hidden={!open}>
        {open && (
          <>
            {!crypto && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-semibold">
                  {es ? 'Acciones de EE. UU. · Sin clasificación' : 'US stocks · Unranked'}
                </h3>
                <div className="flex rounded-full border border-brand-line p-1 text-sm">
                  {[10, 20].map((n) => (
                    <button
                      key={n}
                      className="glass-segment min-h-11 px-3"
                      type="button"
                      aria-pressed={count === n}
                      onClick={() => setCount(n)}
                    >
                      {n} {es ? 'acciones' : 'stocks'}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <iframe
              title={title}
              className="mt-4 w-full h-[400px] border-0"
              referrerPolicy="no-referrer"
              key={url}
              sandbox="allow-same-origin allow-scripts allow-popups allow-popups-to-escape-sandbox"
              src={url}
            />
            <div className="tradingview-widget-copyright text-sm text-brand-muted">
              <a
                href={
                  'https://www.tradingview.com/markets/?utm_source=' +
                  settings.utm_source +
                  '&utm_medium=widget_new&utm_campaign=market-quotes'
                }
                rel="noopener nofollow noreferrer"
                target="_blank"
              >
                <span className="blue-text">{es ? 'Resumen del mercado' : 'Market summary'}</span>
              </a>
              <span className="trademark">{es ? ' de TradingView' : ' by TradingView'}</span>
            </div>
            <a
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-brand-emerald-soft underline"
              href={
                crypto
                  ? 'https://www.tradingview.com/markets/cryptocurrencies/'
                  : 'https://www.tradingview.com/markets/stocks-usa/'
              }
            >
              {es ? 'Abrir en TradingView' : 'Open on TradingView'} ↗
            </a>
            {!crypto && (
              <section
                aria-label={es ? 'Fichas de mercado' : 'Market cards'}
                className="mt-5 grid grid-cols-1 gap-3 lg:grid-cols-2"
              >
                {symbols.map((symbol) => (
                  <QuoteCard key={symbol} symbol={symbol} theme={theme} locale={es ? 'es' : 'en'} />
                ))}
              </section>
            )}
          </>
        )}
      </div>
    </section>
  )
}
