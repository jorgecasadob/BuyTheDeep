import { useState } from 'react'
import { useLanguage } from '../lib/language-context.js'
import { venues, exampleDate, localHour, euroValue } from '../lib/markets.js'

const panel = 'rounded-2xl border border-brand-line bg-brand-panel p-5 sm:p-6 min-w-0 space-y-4'
const link = 'font-semibold text-brand-emerald-soft underline underline-offset-4'
const pill = 'glass-secondary min-h-11 px-4 py-2 text-sm font-semibold'
const topics = [
  ['Stock exchanges', 'Bolsas'],
  ['Shares & ownership', 'Acciones y derechos'],
  ['Indices & ETFs', 'Índices y ETF'],
  ['Trading hours', 'Horarios'],
  ['Currencies & fees', 'Divisas y costes'],
  ['Commodities', 'Materias primas'],
]
function Source({ url, children }) {
  return (
    <a className={link} href={url} target="_blank" rel="noopener noreferrer">
      {children} <span aria-hidden="true">↗</span>
    </a>
  )
}

function Exchanges({ es }) {
  return (
    <>
      <p>
        {es
          ? 'Imagina que quieres comprar una acción de Apple. ¿A quién se la compras? Normalmente a otro inversor o a un intermediario. Apple recibe dinero cuando emite acciones nuevas. En la bolsa suelen cambiar de manos acciones que ya existen.'
          : 'Suppose you buy one Apple share. Who gets your money? Usually another investor or a dealer. Apple raises money when it issues new shares. Most everyday trading involves shares that already exist.'}
      </p>
      <ol className="grid gap-3 md:grid-cols-3">
        {[
          [
            '01',
            es ? 'Tú' : 'You',
            es
              ? 'Eliges la empresa, la cantidad y el tipo de orden.'
              : 'Choose the company, quantity and order type.',
          ],
          [
            '02',
            es ? 'Tu bróker' : 'Your broker',
            es
              ? 'Recibe tu orden y decide dónde enviarla según sus reglas de ejecución.'
              : 'Takes your order and routes it under its execution policy.',
          ],
          [
            '03',
            es ? 'El mercado' : 'Trading venue',
            es
              ? 'Si hay una orden compatible, se puede ejecutar la compra.'
              : 'When a seller meets your terms, your order can fill.',
          ],
        ].map(([n, title, body]) => (
          <li key={n} className="bg-brand-base p-4 rounded-xl">
            <strong>
              <span className="text-brand-emerald-soft mr-2">{n}</span>
              {title}
            </strong>
            <p className="mt-1">{body}</p>
          </li>
        ))}
      </ol>
      <h4 className="font-bold text-base">{es ? '¿NYSE o Nasdaq?' : 'NYSE or Nasdaq?'}</h4>
      <p>
        {es
          ? 'El mercado bursátil reúne todas las operaciones con acciones. Una bolsa es un mercado organizado con sus propias reglas, horarios y requisitos de admisión. La Bolsa de Nueva York (NYSE) combina sistemas electrónicos con un parqué físico. Nasdaq funciona de forma electrónica. Una empresa puede cotizar en una bolsa y tu orden ejecutarse en otro centro de negociación.'
          : 'The stock market is the wider network where shares change hands. An exchange is an organised venue with its own hours and listing rules. The New York Stock Exchange (NYSE) combines electronic trading with a physical floor. Nasdaq operates electronically. A company can list on one exchange while your broker executes your trade elsewhere.'}
      </p>
      <p>
        {es
          ? 'Si la mejor oferta de compra es 49,98 USD y la de venta es 50,02 USD, la diferencia es 0,04 USD. Ese margen se llama spread. Una compra limitada a 50 USD tendrá que esperar si nadie vende a ese precio o por debajo.'
          : 'If buyers bid $49.98 and sellers ask $50.02, the gap is $0.04. That’s the spread. A buy limit at $50 will wait while nobody is willing to sell at $50 or less.'}
      </p>
      <Source url="https://www.nyse.com/trade/trading-information">NYSE</Source>
    </>
  )
}

function Shares({ es }) {
  return (
    <>
      <h4 className="font-bold text-base">{es ? '¿Qué es una acción?' : 'Who owns a share?'}</h4>
      <p>
        {es
          ? 'Una acción es una pequeña parte de una empresa. Si tiene un millón de acciones iguales y compras cien, posees el 0,01 %. Tu rentabilidad depende del precio de venta, los posibles dividendos y los gastos. Puedes perder todo lo invertido.'
          : 'A share is a small ownership stake in a business. If it has a million equal shares and you buy a hundred, you own 0.01%. Your return depends on the sale price, any dividends and costs. You can lose your entire investment.'}
      </p>
      <p>
        {es
          ? 'Si compras acciones a través de un bróker, pueden figurar a nombre de un custodio. Tú sigues siendo el titular económico. Consulta cómo votar y cómo recibir los dividendos, que son pagos en efectivo o en acciones a quienes tienen derecho a cobrarlos. La empresa puede reducirlos o cancelarlos.'
          : 'When you buy shares through a broker, a custodian may appear on the company’s register. You remain the beneficial owner. Ask your broker how to vote and receive dividends. These are payments in cash or shares to eligible holders, and the company can reduce or cancel them.'}
      </p>
      <h4 className="font-bold text-base">
        {es ? 'Acciones ordinarias y preferentes' : 'Common and preferred shares'}
      </h4>
      <p>
        {es
          ? 'Las ordinarias suelen dar derecho a votar, por ejemplo, en la elección del consejo de administración. Las preferentes suelen tener prioridad sobre las ordinarias para cobrar dividendos y en una liquidación, después de los acreedores. A menudo tienen menos derechos de voto.'
          : 'Common shares often let you vote on matters such as electing directors. Preferred shares usually have priority over common shares for dividends and in liquidation, after creditors. They often carry fewer voting rights.'}
      </p>
      <h4 className="font-bold text-base">
        {es ? '¿Por qué hay dos símbolos para Alphabet?' : 'Why does Alphabet have two tickers?'}
      </h4>
      <p>
        {es
          ? 'Cada empresa define sus clases. Las letras no indican calidad. Así se distribuyen los votos ordinarios en Alphabet.'
          : 'Companies define their own classes. The letters aren’t quality grades. Here’s how ordinary voting power works at Alphabet.'}
      </p>
      <dl className="divide-y divide-brand-line">
        {[
          ['A · GOOGL', es ? '1 voto por acción' : '1 vote per share'],
          ['B', es ? '10 votos · sin cotización pública' : '10 votes · privately held'],
          ['C · GOOG', es ? 'Sin voto ordinario' : 'No ordinary votes'],
        ].map(([name, value]) => (
          <div key={name} className="flex flex-wrap justify-between gap-2 py-3">
            <dt className="font-bold">{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-4">
        <Source url="https://www.investor.gov/introduction-investing/investing-basics/investment-products/stocks">
          Investor.gov
        </Source>
        <Source url="https://www.sec.gov/Archives/edgar/data/1652044/000165204426000018/goog-20251231.htm">
          Alphabet · 10-K
        </Source>
      </div>
    </>
  )
}

// Link to official market data or provider guides. FRED carries the S&P series.
const indices = [
  [
    'S&P 500',
    '500 large US companies',
    '500 grandes empresas de EE. UU.',
    'https://fred.stlouisfed.org/series/SP500',
  ],
  [
    'Dow Jones Industrial Average',
    '30 US blue chips, weighted by share price',
    '30 grandes empresas de EE. UU., ponderadas por precio',
    'https://www.spglobal.com/spdji/en/indices/equity/dow-jones-industrial-average/',
  ],
  [
    'Russell 2000',
    'Around 2,000 smaller US companies',
    'Unas 2.000 empresas estadounidenses de pequeña capitalización',
    'https://www.lseg.com/en/ftse-russell/indices/russell-2000-index',
  ],
  [
    'Nasdaq Composite',
    'Broad coverage of Nasdaq-listed shares',
    'Una amplia muestra de las acciones que cotizan en Nasdaq',
    'https://www.nasdaq.com/newsroom/nasdaq-composite-vs-nasdaq-100-what-investors-should-know',
  ],
  [
    'Nasdaq-100',
    '100 large non-financial companies listed on Nasdaq',
    '100 grandes empresas no financieras que cotizan en Nasdaq',
    'https://www.nasdaq.com/products/global-indexes/nasdaq-100/education',
  ],
  [
    'FTSE 100',
    '100 large UK-listed companies',
    '100 grandes empresas que cotizan en el Reino Unido',
    'https://www.lseg.com/en/ftse-russell/indices/ftse100',
  ],
  [
    'IBEX 35',
    '35 highly liquid Spanish-market stocks',
    '35 valores de gran liquidez del mercado español',
    'https://www.bolsasymercados.es/es/bme-exchange/preguntas-frecuentes/que-es-ibex35.html',
  ],
  [
    'EURO STOXX 50',
    '50 leading euro area companies',
    '50 grandes empresas de la zona euro',
    'https://stoxx.com/index/sx5e/',
  ],
  [
    'Nikkei 225',
    '225 shares from Tokyo’s Prime Market',
    '225 acciones del mercado Prime de Tokio',
    'https://indexes.nikkei.co.jp/en/nkave/index/profile?idx=nk225',
  ],
  [
    'Hang Seng',
    'Benchmark for the Hong Kong stock market',
    'Referencia de la bolsa de Hong Kong',
    'https://www.hsi.com.hk/eng/indexes/all-indexes/hsi',
  ],
  [
    'KOSPI',
    'South Korea’s benchmark index for shares on the main market of the Korea Exchange (KRX)',
    'Índice de referencia del mercado principal de la Bolsa de Corea del Sur (KRX)',
    'https://data.krx.co.kr/contents/MDC/MAIN/main/index.cmd?locale=en',
  ],
]
function Indices({ es }) {
  return (
    <>
      <p>
        {es
          ? 'Un índice mide cómo evoluciona un grupo de valores según unas reglas. Si pasa de 1.000 a 1.050 puntos, ha subido un 5 %. Algunas acciones pueden haber bajado. Cuanto mayor sea el peso de una empresa, más influye en el resultado.'
          : 'An index tracks a group of securities using a set of rules. A move from 1,000 to 1,050 points is a 5% rise. Some shares may still have fallen. The more weight a company carries, the more it moves the index.'}
      </p>
      <p>
        {es
          ? 'Cuando alguien dice «compré el S&P 500», suele referirse a un fondo que intenta replicarlo. Un ETF es un fondo que cotiza en bolsa y se compra por participaciones. Hay ETF que siguen índices y otros de gestión activa. Las comisiones y la forma de replicar el índice pueden cambiar el resultado.'
          : 'When someone says “I bought the S&P 500”, they usually mean a fund that aims to track it. An ETF is a fund whose shares trade on an exchange. Some ETFs track indices and others are actively managed. Fees and tracking differences can affect your return.'}
      </p>
      <p>
        {es
          ? 'Nasdaq puede referirse a la bolsa o a un índice. Comprueba cuál aparece en el gráfico.'
          : 'Nasdaq can refer to the exchange or to an index. Check which one the chart shows.'}
      </p>
      {[
        [es ? 'Estados Unidos' : 'United States', 0, 5],
        [es ? 'Europa' : 'Europe', 5, 8],
        ['Asia', 8, indices.length],
      ].map(([label, start, end]) => (
        <section key={label}>
          <h4 className="text-base font-bold">{label}</h4>
          <dl>
            {indices.slice(start, end).map(([name, en, spanish, url]) => (
              <div className="grid sm:grid-cols-2 gap-1 border-b border-brand-line py-3" key={name}>
                <dt>
                  <Source url={url}>{name}</Source>
                </dt>
                <dd>{es ? spanish : en}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </>
  )
}

function Hours({ es }) {
  const [local, setLocal] = useState(false)
  const [date] = useState(exampleDate)
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  const stamp = date.toLocaleDateString(es ? 'es-ES' : 'en-GB', {
    timeZone: 'UTC',
    dateStyle: 'long',
  })
  return (
    <>
      <p>
        {es
          ? 'Estas son las sesiones habituales de acciones de lunes a viernes. Las bolsas de Tokio y Hong Kong hacen una pausa al mediodía. Pulsa en cada mercado para comprobar festivos, cierres anticipados y subastas.'
          : 'These are typical full weekday sessions for shares. Tokyo and Hong Kong pause for lunch. Select an exchange to check holidays, early closes and auction times.'}
      </p>
      <div className="flex flex-wrap gap-2">
        {[false, true].map((value) => (
          <button
            key={String(value)}
            type="button"
            className={
              'glass-segment rounded-full min-h-11 px-4 font-semibold border border-brand-line'
            }
            aria-pressed={local === value}
            onClick={() => setLocal(value)}
          >
            {value ? (es ? 'Mi hora' : 'My time') : es ? 'Hora de la bolsa' : 'Exchange time'}
          </button>
        ))}
      </div>
      <p className="text-sm text-brand-muted break-words" aria-live="polite">
        {local
          ? (es
              ? 'Ejemplo con el huso horario de tu dispositivo'
              : 'Example in your device time zone') +
            ' · ' +
            zone +
            ' · ' +
            stamp
          : es
            ? 'Hora local de cada bolsa'
            : 'Local time at each exchange'}
      </p>
      <dl>
        {venues.map(([name, market, currency, times, url]) => {
          const values = local ? times.map((t) => localHour(date, t, market, zone)) : times
          return (
            <div
              key={name}
              className="flex flex-wrap items-center justify-between gap-2 py-3 border-t border-brand-line"
            >
              <dt>
                <Source url={url}>{name}</Source>
                <span className="block text-xs mt-1 text-brand-muted">
                  {market.replaceAll('_', ' ')} · {currency}
                </span>
              </dt>
              <dd className="tabular-nums font-semibold">
                {values.map(
                  (t, i) =>
                    i % 2 === 0 && (
                      <span key={i} className="block">
                        {t} – {values[i + 1]}
                      </span>
                    ),
                )}
              </dd>
            </div>
          )
        })}
      </dl>
      <p>
        {es
          ? 'La fecha solo sirve para convertir la hora con el horario de verano correspondiente. (−1) indica el día anterior y (+1) el siguiente. El calendario de la bolsa determina si abre ese día. Fuera de la sesión normal puede haber menos compradores y vendedores y un spread mayor.'
          : 'The example date accounts for daylight saving. (−1) means the previous day and (+1) the next day. Check the exchange calendar to see if it opens that day. Extended hours can mean fewer buyers and sellers and a wider spread.'}
      </p>
    </>
  )
}

function Currency({ es }) {
  const [stock, setStock] = useState(10)
  const [fx, setFx] = useState(-10)
  const [fee, setFee] = useState(0.5)
  const money = new Intl.NumberFormat(es ? 'es-ES' : 'en-IE', {
    style: 'currency',
    currency: 'EUR',
  })
  const total = euroValue(stock, fx, fee)
  return (
    <>
      <p>
        {es
          ? 'Compras acciones en dólares con 1.000 €. Si el dólar pierde valor frente al euro, al vender recibirás menos euros por cada dólar. Prueba a cambiar los porcentajes.'
          : 'You buy US shares with €1,000. If the dollar weakens against the euro, you’ll get fewer euros for each dollar when you sell. Try changing the percentages.'}
      </p>
      {[
        [
          es ? 'Cambio de la acción en USD' : 'Share price change in USD',
          stock,
          setStock,
          -50,
          50,
          1,
        ],
        [
          es ? 'Cambio del valor del dólar en euros' : 'Change in euro value of one dollar',
          fx,
          setFx,
          -30,
          30,
          1,
        ],
        [es ? 'Comisión por conversión' : 'Fee per conversion', fee, setFee, 0, 3, 0.1],
      ].map(([label, value, set, min, max, step]) => (
        <label key={label} className="block">
          <span className="flex gap-2 justify-between">
            <span>{label}</span>
            <strong>{String(value).replace('.', es ? ',' : '.')}%</strong>
          </span>
          <input
            aria-label={label}
            type="range"
            min={min}
            max={max}
            step={step}
            value={value}
            onChange={(event) => set(Number(event.target.value))}
            aria-valuetext={value + '%'}
            className="w-full h-9 accent-brand-emerald"
          />
        </label>
      ))}
      <div className="rounded-xl p-4 bg-brand-base" aria-live="polite">
        <div>{es ? 'Al vender y volver a euros' : 'After selling and converting back'}</div>
        <strong className="text-2xl tabular-nums">{money.format(total)}</strong>
        <div>
          {es ? 'Resultado' : 'Gain or loss'} · {money.format(total - 1000)}
        </div>
      </div>
      <p className="text-sm text-brand-muted">
        {es
          ? 'Ejemplo hipotético con dos conversiones y la misma comisión en ambas. Sin otros gastos, dividendos ni impuestos. Una subida del 10 % y una caída del dólar del 10 % dejan 990 € antes de comisiones.'
          : 'Example with two conversions at the same fee. Excludes other charges, dividends and tax. A 10% share gain and a 10% dollar decline leave €990 before fees.'}
      </p>
      <p>
        {es
          ? 'Una misma empresa puede cotizar en varias divisas. Comprar en euros puede evitar una conversión del bróker, pero la exposición económica a otras monedas puede seguir ahí. Comprueba el ISIN, la clase de acción, la divisa y la unidad del precio. En Londres, 250 GBX son 250 peniques, es decir, 2,50 GBP.'
          : 'The same company can trade in several currencies. Buying in euros may avoid a broker conversion while leaving exposure to foreign currencies. Check the security identifier (ISIN), share class, currency and price unit. In London, 250 GBX means 250 pence, or £2.50.'}
      </p>
      <Source url="https://www.investor.gov/introduction-investing/investing-basics/investment-products/international-investing">
        Investor.gov
      </Source>
    </>
  )
}

function Commodities({ es }) {
  return (
    <>
      <p>
        {es
          ? 'Una materia prima es un bien como la plata, el petróleo o el trigo. Su precio depende de la oferta y la demanda. Una mala cosecha puede reducir la oferta de trigo. Un aumento de la producción puede hacer bajar su precio.'
          : 'A commodity is a physical good such as silver, oil or wheat. Supply and demand influence its price. A poor harvest can reduce the supply of wheat. A bumper crop can push prices down.'}
      </p>
      <h4 className="font-bold text-base">
        {es
          ? '¿Qué compras cuando eliges «plata»?'
          : 'What are you buying when you select “silver”?'}
      </h4>
      <ul className="space-y-3 list-disc pl-5">
        <li>
          {es
            ? 'Plata física. Posees el metal y asumes los costes de custodia. El metal no paga dividendos.'
            : 'Physical silver. You own the metal and cover storage costs. The metal pays no dividends.'}
        </li>
        <li>
          {es
            ? 'Acciones de una minera. Posees parte de una empresa. Sus costes y su deuda pueden afectar al precio aunque la plata suba.'
            : 'Mining shares. You own part of a business. Its costs and debt can weigh on the shares even if silver rises.'}
        </li>
        <li>
          {es
            ? 'Un producto cotizado. Lee el folleto para saber si mantiene metal físico o utiliza contratos y qué comisiones cobra.'
            : 'An exchange-traded product. Read the prospectus to see whether it holds metal or uses contracts and what fees it charges.'}
        </li>
        <li>
          {es
            ? 'Futuros. Son contratos con vencimiento que pueden implicar entrega o liquidación en efectivo. El apalancamiento puede generar pérdidas superiores al margen inicial.'
            : 'Futures. These contracts expire and can involve delivery or cash settlement. Leverage can produce losses greater than the initial margin.'}
        </li>
      </ul>
      <Source url="https://www.cmegroup.com/education/lessons/product-gold">
        CME Group · {es ? 'Futuros de oro' : 'Gold futures'}
      </Source>
    </>
  )
}

const marketLessons = [Exchanges, Shares, Indices, Hours, Currency, Commodities]
export function MarketLesson({ index, es }) {
  const Lesson = marketLessons[index]
  return <Lesson es={es} />
}

export default function Markets({ onBack }) {
  const es = useLanguage().language === 'es'
  const [selected, select] = useState(0)
  const title = topics[selected][Number(es)]
  return (
    <section className="mt-5 mx-auto max-w-4xl space-y-4" aria-labelledby="markets-title">
      <button className={pill} type="button" onClick={onBack}>
        ← {es ? 'Volver al índice' : 'Back to Learn'}
      </button>
      <h2 className="font-bold text-2xl" id="markets-title" tabIndex={-1}>
        {es ? 'Cómo funcionan los mercados' : 'How markets work'}
      </h2>
      <nav
        aria-label={es ? 'Temas de mercados' : 'Market topics'}
        className="grid gap-2 grid-cols-2 sm:grid-cols-3"
      >
        {topics.map(([en, spanish], i) => (
          <button
            type="button"
            aria-pressed={selected === i}
            aria-controls="market-lesson"
            className={
              'min-w-0 rounded-2xl border min-h-12 py-2 px-3 text-left text-sm font-semibold [overflow-wrap:anywhere] ' +
              (selected === i
                ? 'border-brand-emerald-soft text-brand-emerald-soft bg-brand-panel'
                : 'border-brand-line')
            }
            key={en}
            onClick={() => select(i)}
          >
            <span className="text-xs mr-2 tabular-nums">0{i + 1}</span>
            {es ? spanish : en}
          </button>
        ))}
      </nav>
      <article id="market-lesson" className={panel + ' text-sm leading-relaxed sm:text-base'}>
        <h3 aria-live="polite" className="text-xl font-bold">
          {title}
        </h3>
        <MarketLesson index={selected} es={es} />
      </article>
      <button type="button" className={pill} onClick={onBack}>
        ← {es ? 'Volver a los temas de inversión' : 'Return to the Learn index'}
      </button>
    </section>
  )
}
