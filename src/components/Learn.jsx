import GrowthChart from './GrowthChart.jsx'
import Playbook from './Playbook.jsx'
import { useState, useEffect, useRef } from 'react'
import CryptoBasics from './CryptoBasics.jsx'
import Markets from './Markets.jsx'
import { useLanguage } from '../lib/language-context.js'
import { project } from '../lib/scenarios.js'
import Brokers from './Brokers.jsx'

const lessons = [
  [
    'How to read a scanner score',
    'Cómo interpretar la puntuación del escáner',
    'In the 20 December 2024 sample, AMD earns 15 points for its decline from the high, 10 for proximity to the low, 7.65 for distance below the 21-day moving average and 10 for volatility. That gives 42.65 out of 45. The remaining 55 points lack data. Check the missing requirements before comparing it with a more complete report.',
    'En la muestra del 20 de diciembre de 2024, AMD suma 15 puntos por la caída desde el máximo, 10 por la cercanía al mínimo, 7,65 por la distancia bajo la media exponencial de 21 sesiones y 10 por volatilidad. Son 42,65 de 45. Faltan datos para los otros 55 puntos. Revisa los requisitos pendientes antes de compararla con un informe más completo.',
  ],
  [
    'From a first order to a swing trade',
    'De la primera orden al swing trading',
    'A swing trade aims to capture a move over days or weeks. In a cash account, check the ticker, exchange, currency and share quantity. Choose shares without leverage, review fees and confirm the order. A buy limit caps the price. After a fill at $50, a 10% target means a sell limit of $55 before costs. It may fill only partly or never. Check expiry. This app never sends orders.',
    'El swing trading busca aprovechar un movimiento de días o semanas. En una cuenta al contado, revisa símbolo, mercado, divisa y cantidad. Selecciona acciones sin apalancamiento, revisa los gastos y confirma. Una compra limitada fija el precio máximo. Si compras a 50 USD, un objetivo del 10 % equivale a una venta limitada a 55 USD antes de gastos. Puede ejecutarse en parte o nunca. Comprueba la vigencia. La aplicación no envía órdenes.',
  ],
  [
    'What if the price falls?',
    '¿Y si baja el precio?',
    'At $40, that $50 share has lost 20%. It takes a 25% rise to break even before costs. Holding keeps the chance of recovery and any eligible dividends, but ties up cash. Revisit why you bought. A business can fail and the share can lose all its value.',
    'A 40 USD, la acción de 50 USD ha perdido un 20 %. Necesita subir un 25 % para recuperar el coste inicial antes de gastos. Mantenerla permite participar en una recuperación y cobrar posibles dividendos, pero inmoviliza capital. Revisa por qué compraste. La empresa puede quebrar y la acción perder todo su valor.',
  ],
  [
    'Building a portfolio over years',
    'Crear una cartera a largo plazo',
    'Your portfolio is everything you hold. Spreading investments across companies and sectors reduces reliance on any one business. A fund tracking the S&P 500 gives exposure to large US companies. Compare fund fees and tracking differences. Monthly contributions buy more shares at lower prices and fewer at higher prices. Losses are still possible.',
    'Tu cartera reúne todas tus inversiones. Repartirlas entre empresas y sectores reduce la dependencia de una sola compañía. Un fondo que replica el S&P 500 da exposición a grandes empresas estadounidenses. Compara los gastos y las diferencias de seguimiento. Una aportación fija compra más participaciones cuando el precio baja y menos cuando sube. Sigue habiendo riesgo de pérdidas.',
  ],
]
const input =
  'mt-1 w-full min-w-0 block rounded-xl border border-brand-line bg-brand-base p-3 text-base'
const panel = 'rounded-2xl border border-brand-line bg-brand-panel p-5 space-y-4 min-w-0'
const number = (v) => (v.trim() === '' ? NaN : Number(v.replace(',', '.')))

// Avoid changing the URL fragment used by account recovery.
const topics = [
  ['getting-started', 'Getting started with the strategy', 'Primeros pasos con la estrategia'],
  ['broker-finder', 'Brokers', 'Brókeres'],
  ['portfolio-simulator', 'Investment calculator', 'Calculadora de inversión'],
  ['learn-swing', 'Swing trading', 'Swing trading'],
  ['learn-no-leverage', 'Shares & leverage', 'Acciones y apalancamiento'],
  ['caroni-playbook', 'Caroni playbook', 'Estrategia Caroni'],
  ['while-holding', 'While you hold', 'Mientras inviertes'],
  ['average-down', 'Averaging down', 'Promediar a la baja'],
]
function jump(id) {
  const target = document.getElementById(id)
  if (!target) return
  target.focus({ preventScroll: true })
  target.scrollIntoView({
    block: 'start',
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  })
}
function Contents() {
  const { language } = useLanguage()
  const es = language === 'es'
  return (
    <nav aria-labelledby="learn-index" className="lg:col-span-2 space-y-3 min-w-0">
      <h2 id="learn-index" tabIndex={-1} className="text-lg font-bold">
        {es ? 'Índice' : 'Jump to a topic'}
      </h2>
      <div className="grid gap-x-6 sm:grid-cols-2">
        {topics.map(([id, en, spanish]) => (
          <button
            key={id}
            type="button"
            aria-controls={id}
            onClick={() => jump(id)}
            className="border-b border-brand-line flex min-h-11 min-w-0 hover:text-brand-emerald-soft items-center justify-between gap-1 px-3 py-2 text-left text-xs sm:text-sm font-semibold"
          >
            <span className="min-w-0 [overflow-wrap:anywhere]">{es ? spanish : en}</span>
            <span className="text-brand-emerald-soft" aria-hidden="true">
              ↓
            </span>
          </button>
        ))}
      </div>
    </nav>
  )
}

function Calculator() {
  const [years, setYears] = useState(10)
  const [includeIndex, setIncludeIndex] = useState(false)
  const { language, locale } = useLanguage(),
    es = language === 'es'
  const [initial, start] = useState('1000'),
    [monthly, deposit] = useState('100'),
    [rate, setRate] = useState('5')
  const [custom, toggle] = useState(false)
  const [stocks, setStocks] = useState(
    ['AAPL', 'CAT', 'NVDA'].map((symbol) => ({ symbol, rate: '5' })),
  )
  function update(i, fields) {
    setStocks(stocks.map((r, j) => (i === j ? { ...r, ...fields } : r)))
  }
  const symbols = stocks.map((s) => s.symbol.trim().toUpperCase())
  const valid =
    !custom ||
    (symbols.every((s) => /^[A-Z][A-Z0-9.-]{0,14}$/.test(s)) &&
      new Set(symbols).size === stocks.length)
  const data =
    valid &&
    project(
      number(initial),
      number(monthly),
      custom
        ? [...stocks.map((s) => number(s.rate)), ...(includeIndex ? [number(rate)] : [])]
        : [number(rate)],
      { monthlyPoints: true },
    )

  const money = (v) =>
    v.toLocaleString(locale, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
  const annual = es ? 'Rentabilidad anual de la inversión (%)' : 'Annual return on investment (%)'
  function field(label, value, change) {
    return (
      <label className="block text-sm min-w-0">
        {label}
        <input
          className={input}
          inputMode="text"
          value={value}
          onChange={(e) => change(e.target.value)}
        />
      </label>
    )
  }
  return (
    <article className={panel}>
      <h2 id="portfolio-simulator" tabIndex={-1} className="font-bold text-xl">
        {es ? 'Simula tu cartera' : 'Portfolio simulator'}
      </h2>
      <p className="text-sm text-neutral-300">
        {es
          ? 'Tú eliges las tasas. Son ejemplos hipotéticos, sin datos de mercado ni previsiones.'
          : 'Choose your own rates. These are hypothetical examples without market data or forecasts.'}
      </p>
      <div className="flex flex-wrap gap-2">
        {['S&P 500', es ? 'Mis acciones' : 'Custom stocks'].map((name, i) => (
          <button
            key={name}
            className={
              (custom === !!i ? 'glass-primary' : 'glass-secondary') +
              ' px-4 py-3 text-sm font-semibold'
            }
            aria-pressed={custom === !!i}
            onClick={() => toggle(!!i)}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {field(es ? 'Inicial (USD)' : 'Initial (USD)', initial, start)}
        {field(es ? 'Mensual (USD)' : 'Monthly (USD)', monthly, deposit)}
      </div>
      {custom ? (
        <div className="space-y-2">
          <label className="flex min-h-11 gap-2 items-center text-sm font-semibold">
            <input
              type="checkbox"
              className="size-5 accent-brand-emerald"
              checked={includeIndex}
              onChange={(event) => setIncludeIndex(event.target.checked)}
            />
            {es ? 'Añadir el S&P 500' : 'Include S&P 500'}
          </label>
          {includeIndex && (
            <div className="space-y-2 border-b border-brand-line pb-3">
              {field(
                es ? 'Rentabilidad anual del S&P 500 (%)' : 'S&P 500 annual return (%)',
                rate,
                setRate,
              )}
              <p className="text-xs text-brand-muted">
                {es
                  ? 'El índice y cada acción reciben la misma aportación. Puede haber empresas repetidas dentro del índice.'
                  : 'The index and each stock get equal contributions. Some stocks may also be in the index.'}
              </p>
            </div>
          )}
          {stocks.map((s, i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
              {field((es ? 'Símbolo ' : 'Ticker ') + (i + 1), s.symbol, (v) =>
                update(i, { symbol: v.toUpperCase() }),
              )}
              {field(annual, s.rate, (v) => update(i, { rate: v }))}
              <button
                className="glass-secondary p-3"
                aria-label={(es ? 'Eliminar ' : 'Remove ') + (i + 1)}
                disabled={stocks.length === 1}
                onClick={() => setStocks(stocks.filter((_, j) => i !== j))}
              >
                ×
              </button>
            </div>
          ))}
          <button
            className="text-brand-emerald-soft text-sm py-2"
            onClick={() => setStocks([...stocks, { symbol: '', rate: '5' }])}
          >
            + {es ? 'Añadir acción' : 'Add stock'}
          </button>
        </div>
      ) : (
        field(annual, rate, setRate)
      )}
      {data ? (
        <>
          <GrowthChart series={data} years={years} setYears={setYears} money={money} />
          <details className="text-sm">
            <summary className="cursor-pointer font-semibold">
              {es ? 'Comparar los tres plazos' : 'Compare all three horizons'}
            </summary>
            {[5, 10, 20].map((n) => (
              <div
                key={n}
                className="mt-2 border-t border-brand-line pt-2 tabular-nums break-words"
              >
                <b>
                  {n} {es ? 'años' : 'years'} · {money(data[n * 12].value)}
                </b>
                <p className="text-xs text-brand-muted">
                  {es ? 'Aportado' : 'Paid in'} {money(data[n * 12].paid)} ·{' '}
                  {es ? 'Resultado' : 'Gain/loss'} {money(data[n * 12].value - data[n * 12].paid)}
                </p>
              </div>
            ))}
          </details>
        </>
      ) : (
        <p role="alert" className="text-sm leading-relaxed">
          {es
            ? 'Usa símbolos únicos, importes de 0 a 1.000 millones y tasas superiores a −100 % y de hasta 100 %.'
            : 'Use unique tickers, amounts from 0 to 1 billion and rates above −100% up to 100%.'}
        </p>
      )}
      <p className="text-xs leading-relaxed text-brand-muted">
        {es
          ? 'Aportaciones al final de cada mes. Reparto inicial y mensual a partes iguales, sin rebalanceo. Rentabilidad anual constante con dividendos reinvertidos. Sin impuestos, gastos ni inflación.'
          : 'End-of-month deposits. Initial and monthly amounts split equally without rebalancing. Constant annual total returns with dividends reinvested. Excludes taxes, costs and inflation.'}
      </p>
    </article>
  )
}

function SwingBasics() {
  const { language, t } = useLanguage()
  const cfdUrl = `https://www.cnmv.es/portal/inversor/cfd?lang=${language === 'es' ? 'es' : 'en'}`
  return (
    <section
      aria-labelledby="learn-swing"
      className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]"
    >
      <div className="rounded-2xl border border-brand-line bg-brand-panel p-5 sm:p-6">
        <h2 tabIndex={-1} id="learn-swing" className="text-lg font-semibold">
          {t('A swing-trading mindset')}
        </h2>
        <p className="mt-2 text-sm text-brand-emerald-soft">{t('Buy low. Sell high.')}</p>
        <p className="mt-3 text-sm leading-relaxed text-neutral-300">
          {t(
            'Our focus is on price recoveries over days, weeks or months, rather than holding every stock for years. Long-term investing is possible too, but the Trading Log is built around recording completed decisions and learning from them.',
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
        aria-labelledby="learn-no-leverage"
        className="rounded-2xl border border-brand-gold/30 bg-brand-panel p-5 sm:p-6"
      >
        <h2
          tabIndex={-1}
          id="learn-no-leverage"
          className="text-lg font-semibold text-brand-gold-soft"
        >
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
  )
}
export default function Learn({ reading = null, onOpen, onBack }) {
  const { language } = useLanguage(),
    es = language === 'es'
  // Keep the simulator and broker selection mounted while reading.
  const returning = useRef(null)
  useEffect(() => {
    if (reading) jump(reading + '-title')
    else if (returning.current) jump(returning.current + '-open')
    returning.current = reading
  }, [reading])
  const guides = [
    [
      'markets',
      es ? 'Para principiantes' : 'New to investing?',
      es ? 'Cómo funcionan los mercados' : 'How markets work',
      es
        ? 'Bolsas, acciones, índices, horarios, divisas y materias primas.'
        : 'Exchanges, shares, indices, trading hours, currencies and commodities.',
    ],
    [
      'crypto-basics',
      es ? 'Riesgo extremadamente alto' : 'Ultra-high risk',
      es ? 'Guía de criptomonedas' : 'Crypto essentials',
      es
        ? 'De Bitcoin al staking de ETH, las memecoins y los productos cotizados.'
        : 'From Bitcoin to ETH staking, memecoins and exchange-traded products.',
    ],
  ]
  return (
    <>
      {reading === 'markets' && <Markets onBack={onBack} />}
      {reading === 'crypto-basics' && <CryptoBasics onBack={onBack} />}
      <div hidden={!!reading}>
        <section className="mx-auto max-w-4xl space-y-6 mt-5">
          <h2 className="text-xl font-bold">{es ? 'Empieza aquí' : 'Start here'}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {guides.map(([id, label, title, description]) => (
              <button
                key={id}
                id={id + '-open'}
                type="button"
                onClick={() => onOpen(id)}
                className="self-stretch flex items-center justify-between gap-4 rounded-2xl border border-brand-line bg-brand-panel p-5 text-left hover:border-brand-emerald-soft"
              >
                <span>
                  <span className="block text-xs font-bold uppercase tracking-widest text-brand-emerald-soft">
                    {label}
                  </span>
                  <span className="block text-xl font-bold mt-1">{title}</span>
                  <span className="block text-sm text-neutral-300 mt-1">{description}</span>
                </span>
                <span
                  aria-hidden="true"
                  className="glass-secondary grid size-11 shrink-0 place-items-center text-xl text-brand-emerald-soft"
                >
                  →
                </span>
              </button>
            ))}
          </div>
          <Contents />
          <div className="lg:col-span-2 min-w-0">
            <SwingBasics />
          </div>

          <div className="space-y-4 min-w-0">
            <article className={panel}>
              <h2 tabIndex={-1} id="getting-started" className="text-xl font-bold">
                {es ? 'Primeros pasos con la estrategia' : 'Getting started with the strategy'}
              </h2>
              {lessons.map(([en, title, body, copy], i) => (
                <details key={en} className="border-t border-brand-line pt-3">
                  <summary className="cursor-pointer font-semibold py-1">
                    <span className="text-brand-emerald-soft mr-2">0{i + 1}</span>
                    {es ? title : en}
                  </summary>
                  <p className="text-sm leading-relaxed text-neutral-300 mt-2">
                    {es ? copy : body}
                  </p>
                </details>
              ))}
              <a
                className="block text-sm text-brand-emerald-soft"
                target="_blank"
                rel="noopener noreferrer"
                href="https://www.investor.gov/introduction-investing/investing-basics/how-stock-markets-work/types-orders"
              >
                Investor.gov · {es ? 'Tipos de órdenes (inglés)' : 'Order types'} ↗
              </a>
            </article>
            <Playbook />
            <Brokers />
          </div>
          <Calculator />
          <button
            className="lg:col-span-2 glass-secondary min-h-11 justify-self-center px-5 text-sm"
            onClick={() => jump('learn-index')}
          >
            {es ? 'Volver al índice' : 'Back to topics'} ↑
          </button>
        </section>
      </div>
    </>
  )
}
