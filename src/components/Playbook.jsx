/** Caroni's research workflow and a hypothetical exit comparison.
 * No quotes, journal writes or brokerage connections are involved.
 */
import { useState } from 'react'
import { useLanguage } from '../lib/language-context.js'
import { formatReturn } from '../lib/trading-log.js'

function ExitExample() {
  const { language, locale } = useLanguage()
  const es = language === 'es'
  const [target, change] = useState(null)
  const cash = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  })
  // A fixed 100-share example makes it easy to compare the same initial outlay.
  const orders =
    target === null
      ? [
          [50, 105],
          [50, 110],
        ]
      : [[100, 100 + target]]
  const profit = orders.reduce((sum, [quantity, price]) => sum + quantity * (price - 100), 0)
  return (
    <div className="min-w-0 space-y-4 rounded-2xl border border-brand-line bg-brand-panel p-4 sm:p-5">
      <h3 className="font-bold">{es ? 'Compara las salidas' : 'Compare exit plans'}</h3>
      <p className="text-sm">
        {es
          ? 'Imagina que compramos 100 acciones a 100 USD cada una.'
          : 'Say we bought 100 shares at $100 each.'}
      </p>
      <div
        role="group"
        aria-label={es ? 'Plan de salida' : 'Exit plan'}
        className="flex flex-wrap gap-2"
      >
        {[5, 8, 10, null].map((n) => (
          <button
            type="button"
            key={n ?? 'split'}
            className={
              (n === target ? 'glass-primary' : 'glass-secondary') +
              ' min-h-11 px-3 text-sm font-semibold'
            }
            aria-pressed={target === n}
            onClick={() => change(n)}
          >
            {n ? '+' + n + '%' : es ? 'En dos tramos' : 'Split exit'}
          </button>
        ))}
      </div>
      <div aria-live="polite" aria-atomic="true" className="space-y-3 tabular-nums">
        {orders.map(([count, price]) => (
          <div
            key={price}
            className="flex flex-wrap justify-between gap-2 border-b border-brand-line pb-3 text-sm"
          >
            <span>
              {es ? 'Vender' : 'Sell'} {count} × {cash.format(price)}
            </span>
            <b>+{cash.format(count * (price - 100))}</b>
          </div>
        ))}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-brand-muted">
            {es
              ? 'Ganancia bruta si se ejecuta todo al límite'
              : 'Gross gain if all shares sell at the limits'}
          </span>
          <strong className="text-xl text-brand-emerald-soft">
            +{cash.format(profit)} · {formatReturn(profit / 100, locale)}
          </strong>
        </div>
        {target === null && (
          <p className="text-sm leading-relaxed">
            {es
              ? '¿Y si solo se ejecuta la primera orden? Ganamos 250 USD en 50 acciones. Si después vendemos las otras 50 a 90 USD, perdemos 500 USD en ese tramo. Resultado total de la operación: −250 USD (−2,5 %).'
              : 'What if only the first order fills? We lock in $250 on 50 shares. If we later sell the other 50 at $90, we lose $500 on that half. The whole trade ends down $250 (−2.5%).'}
          </p>
        )}
      </div>
      <p className="text-xs leading-relaxed text-brand-muted">
        {es
          ? 'Ejemplo antes de gastos e impuestos. Una orden limitada de venta fija un precio mínimo. Puede ejecutarse en parte o nunca y no limita las pérdidas.'
          : 'Before fees and taxes. A sell limit sets a minimum sale price. It can fill partially or never, and it offers no protection against a fall.'}
      </p>
    </div>
  )
}

// Use the same entry as the exit example. Cash stays uninvested and inflation
// covers the whole holding period, so the two returns share a time horizon.
function HoldingExample() {
  const { language, locale } = useLanguage()
  const es = language === 'es'
  const [price, setPrice] = useState(105)
  const [paid, setPaid] = useState(true)
  const shares = 100
  const cost = shares * 100
  const income = paid ? shares * 0.5 : 0
  const total = shares * price + income
  const inflation = 0.02
  const money = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  })
  const metrics = [
    [es ? 'Dividendos cobrados' : 'Cash dividends', money.format(income)],
    [es ? 'Rentabilidad total' : 'Total return', formatReturn(100 * (total / cost - 1), locale)],
    [
      es ? 'Tras la inflación' : 'After inflation',
      formatReturn(100 * (total / cost / (1 + inflation) - 1), locale),
    ],
  ]
  return (
    <section aria-labelledby="while-holding" className="space-y-4 border-t border-brand-line pt-5">
      <h3 tabIndex={-1} id="while-holding" className="text-xl font-bold">
        {es ? 'La paciencia es parte de la estrategia' : 'Patience is part of the strategy'}
      </h3>
      <p className="text-sm leading-relaxed text-neutral-200 max-w-3xl">
        {es
          ? 'Antes de comprar nos hacemos una pregunta. Si el rebote tarda un año, ¿seguiríamos queriendo ser socios de esta empresa? Fijamos un precio objetivo. Mientras esperamos, seguimos revisando el negocio.'
          : 'Before we buy, we ask ourselves one question. If the rebound takes a year, would we still want to own this business? We set a target price and keep checking how the company is doing while we wait.'}
      </p>
      <div className="grid gap-5 lg:grid-cols-2 items-start">
        <div className="space-y-4">
          {[
            [
              es ? 'Ingresos mientras esperamos' : 'Income while we wait',
              es
                ? 'Podemos cobrar dividendos aunque la acción siga por debajo del precio de compra. Con 100 acciones, un pago de 0,50 USD por acción nos deja 50 USD brutos si tenemos derecho a cobrarlo. La empresa puede reducir o suspender el dividendo.'
                : 'We can collect dividends even while the shares trade below our entry price. With 100 eligible shares, a single $0.50 dividend pays us $50 before tax. The company can cut or suspend the dividend.',
            ],
            [
              es ? 'Voz en la empresa' : 'A say in the company',
              es
                ? 'En muchas empresas de EE. UU., una sola acción con derecho a voto permite participar en la elección del consejo de administración. El consejo suele nombrar al director ejecutivo. Revisa la clase de acción y las instrucciones de voto de tu bróker.'
                : 'At many US companies, even one voting share can give us a say in electing directors. The board usually chooses the CEO. Check the share class and your broker’s voting instructions.',
            ],
            [
              es ? 'Poder adquisitivo' : 'Purchasing power',
              es
                ? 'Invertir parte de los ahorros puede ayudarnos a superar la inflación si la subida del precio y los dividendos, una vez descontados gastos e impuestos, superan la inflación del mismo periodo. La recuperación puede no llegar y el capital está en riesgo.'
                : 'Investing part of our savings can help preserve purchasing power. We come out ahead when price gains and dividends, after costs and taxes, beat inflation over the same period. Shares may never recover, so the money we invest is at risk.',
            ],
          ].map(([title, copy]) => (
            <div key={title}>
              <h4 className="font-semibold text-brand-emerald-soft">{title}</h4>
              <p className="mt-1 text-sm leading-relaxed text-neutral-300">{copy}</p>
            </div>
          ))}
        </div>
        <div className="min-w-0 space-y-4 rounded-2xl border border-brand-line bg-brand-panel p-4 sm:p-5">
          <h4 className="font-bold">{es ? 'Seis meses después' : 'Six months later'}</h4>
          <p className="text-sm">
            {es
              ? 'Seguimos con las 100 acciones compradas a 100 USD. Supongamos que los precios al consumidor subieron un 2 % en esos seis meses.'
              : 'We still hold all 100 shares bought at $100 each. Suppose consumer prices rose 2% over those six months.'}
          </p>
          <div
            role="group"
            aria-label={es ? 'Precio por acción' : 'Share price'}
            className="flex flex-wrap gap-2"
          >
            {[95, 100, 105].map((n) => (
              <button
                type="button"
                className={
                  (n === price ? 'glass-primary' : 'glass-secondary') +
                  ' min-h-11 px-3 text-sm font-semibold'
                }
                key={n}
                aria-pressed={price === n}
                onClick={() => setPrice(n)}
              >
                {money.format(n)}
              </button>
            ))}
          </div>
          <label className="flex min-h-11 items-center gap-3 text-sm cursor-pointer">
            <input
              type="checkbox"
              className="size-5 accent-brand-emerald"
              checked={paid}
              onChange={(event) => setPaid(event.target.checked)}
            />
            {es
              ? 'Incluir un dividendo de 0,50 USD por acción'
              : 'Include one $0.50 dividend per share'}
          </label>
          <dl aria-live="polite" aria-atomic="true" className="space-y-2">
            {metrics.map(([label, value]) => (
              <div
                key={label}
                className="flex flex-wrap gap-2 justify-between items-center border-t border-brand-line pt-2"
              >
                <dt className="text-sm text-neutral-300">{label}</dt>
                <dd className="font-bold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="text-xs leading-relaxed text-brand-muted">
            {es
              ? 'Ejemplo hipotético antes de impuestos y gastos. El dividendo se mantiene en efectivo. Prueba con 100 USD para ver qué ocurre al recuperar el precio de compra.'
              : 'Hypothetical example before taxes and costs. Dividends stay in cash. Try $100 to see what happens when the shares return to our entry price.'}
          </p>
        </div>
      </div>
    </section>
  )
}

// Fixed first purchase, variable second lot. Full precision until display.
// This example deliberately excludes dividends to isolate the effect of adding shares.
function AverageDown() {
  const { language, locale } = useLanguage()
  const es = language === 'es'
  const [added, setAdded] = useState(100)
  const shares = 100 + added
  const extra = 90 * added
  const invested = 10000 + extra
  const basis = invested / shares
  const cash = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  })
  const usd = (n) => cash.format(n)
  const metrics = [
    [es ? 'Capital adicional' : 'Additional cash', usd(extra)],
    [es ? 'Coste medio por acción' : 'Average cost per share', usd(basis)],
    [
      es ? 'Subida necesaria desde 90 USD' : 'Rise needed from $90',
      formatReturn(100 * (basis / 90 - 1), locale),
    ],
    [
      es ? 'Pérdida a 90 USD' : 'Loss at $90',
      usd(90 * shares - invested) +
        ' · ' +
        formatReturn(100 * ((90 * shares) / invested - 1), locale),
    ],
    [es ? 'Si baja a 80 USD' : 'If it falls to $80', usd(80 * shares - invested)],
  ]
  return (
    <section className="space-y-4 border-t border-brand-line pt-5" aria-labelledby="average-down">
      <h3 tabIndex={-1} id="average-down" className="text-xl font-bold">
        {es ? '¿Qué significa promediar a la baja?' : 'What does averaging down mean?'}
      </h3>
      <div className="grid gap-5 lg:grid-cols-2 items-start">
        <div className="space-y-3 text-sm leading-relaxed text-neutral-300">
          <p>
            {es
              ? 'Compramos 100 acciones a 100 USD. Ahora cotizan a 90 USD. Vamos perdiendo un 10 % y necesitamos una subida del 11,11 % para recuperar lo invertido. ¿Qué cambia si compramos más a 90 USD?'
              : 'We bought 100 shares at $100. Now they trade at $90. We’re down 10% and need an 11.11% rise to break even. What changes if we buy more at $90?'}
          </p>
          <p>
            {es
              ? 'Sumamos lo pagado en ambas compras y dividimos entre todas las acciones. Si compramos otras 100, pagamos 19.000 USD por 200 acciones. A 95 USD ya recuperamos lo invertido, aunque el primer lote siga en pérdidas.'
              : 'Add up both purchases and divide by the total number of shares. Another 100 shares brings our cost to $19,000 for 200 shares. We break even at $95, even though the first lot is still down.'}
          </p>
          <p>
            {es
              ? 'Al comprar seguimos perdiendo 1.000 USD. El porcentaje baja porque hemos invertido más dinero. El precio tiene menos camino que recorrer, pero puede tardar o no recuperarse nunca. Con el doble de acciones, cada dólar de caída nos cuesta el doble.'
              : 'We’re still down $1,000 right after buying. The percentage looks smaller because we’ve invested more. The price has less ground to cover, but there’s no guarantee it gets there sooner, or at all. With twice the shares, each $1 drop costs us twice as much.'}
          </p>
          <p className="text-brand-emerald-soft font-semibold">
            {es
              ? 'Antes de ampliar, ¿compraríamos hoy esta empresa si no tuviéramos acciones? ¿Qué parte de la cartera quedaría en una sola empresa?'
              : 'Before adding, would we buy this business today if we owned none of it? How much of our portfolio would then depend on one company?'}
          </p>
        </div>
        <div className="min-w-0 space-y-4 rounded-2xl border border-brand-line bg-brand-panel p-4 sm:p-5">
          <h4 className="font-bold">
            {es ? 'Acciones adicionales a 90 USD' : 'Extra shares at $90'}
          </h4>
          <div className="flex flex-wrap gap-2" role="group" aria-labelledby="average-down">
            {[0, 50, 100, 200].map((n) => (
              <button
                type="button"
                className={
                  (added === n ? 'glass-primary' : 'glass-secondary') +
                  ' min-h-11 px-3 text-sm font-semibold'
                }
                key={n}
                aria-pressed={added === n}
                onClick={() => setAdded(n)}
              >
                {n ? '+' + n : es ? 'Sin compra' : 'No purchase'}
              </button>
            ))}
          </div>
          <div aria-live="polite" aria-atomic="true" className="space-y-3">
            <p className="text-brand-emerald-soft font-bold tabular-nums">
              {usd(invested)} ÷ {shares} ≈ {usd(basis)}
            </p>
            <dl className="space-y-2">
              {metrics.map(([label, value]) => (
                <div
                  key={label}
                  className="flex flex-wrap justify-between gap-2 border-t border-brand-line pt-2 text-sm"
                >
                  <dt>{label}</dt>
                  <dd className="font-bold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
          <p className="text-xs text-brand-muted">
            {es
              ? 'Ejemplo independiente, sin dividendos, gastos ni impuestos.'
              : 'Separate example excluding dividends, fees and taxes.'}
          </p>
        </div>
      </div>
    </section>
  )
}

export default function Playbook() {
  const { language } = useLanguage()
  const es = language === 'es'
  const steps = es
    ? [
        [
          '¿Cuánto ha caído?',
          'El buscador filtra empresas de al menos 10.000 millones de USD que cotizan un 15 % o más por debajo de su máximo de 52 semanas. Analizamos hasta 20 de las mayores caídas. El Top 10 o 20 nos indica qué investigar primero.',
        ],
        [
          '¿Qué ha cambiado en la empresa?',
          'Revisamos ventas, beneficios, flujo de caja libre y deuda. Los sectores financiero e inmobiliario necesitan un análisis aparte. Comparamos el PER actual con la mediana de al menos tres PER anuales positivos de la propia empresa. Una caída de los beneficios puede hacer que una acción parezca barata sin serlo.',
        ],
        [
          '¿Qué nos dice el gráfico?',
          'Miramos dónde está el precio dentro del rango de 52 semanas. La media móvil exponencial de 21 sesiones (EMA 21) da más peso a los últimos cierres. El ATR de 14 sesiones nos ayuda a medir cuánto suele moverse el precio. Estar por debajo de la media no garantiza un rebote.',
        ],
        [
          '¿Cómo planificamos la venta?',
          'Compramos acciones al contado, sin apalancamiento ni CFD. En el bróker solemos fijar una venta limitada al 5 %, 8 % o 10 % por encima de la entrada, o dividirla en dos tramos.',
        ],
      ]
    : [
        [
          'How far has it fallen?',
          'The scanner looks for companies worth at least $10 billion trading 15% or more below their 52-week high. We look deeper into up to 20 of the largest drops. The Top 10 or Top 20 tells us where to start reading.',
        ],
        [
          'What changed in the business?',
          'We check sales, earnings, free cash flow and debt. Financial and real estate companies need a separate look. We compare today’s price-to-earnings ratio (P/E) with the company’s own median from at least three positive annual readings. If earnings are shrinking, yesterday’s bargain can get expensive fast.',
        ],
        [
          'What does the chart tell us?',
          'We locate the price in its 52-week range. The 21-day exponential moving average (EMA) gives recent closes more weight. The 14-day average true range (ATR) gives us a sense of a typical daily move. A price below the EMA can still fall further.',
        ],
        [
          'How do we plan the exit?',
          'We buy shares outright, without leverage or CFDs. At our broker, we usually set a sell limit 5%, 8% or 10% above entry. Sometimes we split the exit.',
        ],
      ]
  return (
    <article
      aria-labelledby="caroni-playbook"
      className="lg:col-span-2 min-w-0 space-y-4 rounded-2xl border border-brand-line bg-linear-to-br from-brand-panel to-brand-intro-end p-4 sm:p-6"
    >
      <h2
        tabIndex={-1}
        id="caroni-playbook"
        className="text-xl font-bold tracking-tight text-brand-emerald-soft"
      >
        {es ? 'La estrategia de Caroni Trading' : 'The Caroni Trading playbook'}
      </h2>
      <p className="max-w-3xl text-sm sm:text-base">
        {es
          ? 'Nos gustan las caídas cuando el negocio sigue sólido. Buscamos aprovechar una recuperación en días, semanas o meses. Así pasamos del buscador a un plan de venta.'
          : 'We like a beaten-down stock when the business still looks solid. We’re looking for a rebound over days, weeks or months. Here’s how we go from a shortlist to an exit plan.'}
      </p>
      <div className="grid gap-5 lg:grid-cols-2 items-start">
        <div className="space-y-3">
          {steps.map(([title, text], i) => (
            <details key={i} className="border-t border-brand-line pt-3">
              <summary className="cursor-pointer font-semibold py-1">
                <span className="mr-2 text-brand-emerald-soft">0{i + 1}</span>
                {title}
              </summary>
              <p className="mt-2 text-sm leading-relaxed text-neutral-300">{text}</p>
            </details>
          ))}
          <p className="text-xs leading-relaxed text-brand-muted">
            {es
              ? 'La puntuación mide la coincidencia con nuestros criterios. Si falta un dato obligatorio, como la participación institucional, la evaluación queda sin confirmar. Los objetivos son ejemplos de nuestra estrategia, no previsiones ni recomendaciones.'
              : 'The score measures how closely a stock fits our criteria. Missing required data, such as institutional ownership, leaves the result unconfirmed. These targets illustrate our approach. They are neither forecasts nor recommendations.'}
          </p>
        </div>
        <ExitExample />
      </div>
      <HoldingExample />
      <AverageDown />
    </article>
  )
}
