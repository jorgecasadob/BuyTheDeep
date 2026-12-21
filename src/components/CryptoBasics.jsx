import { useLanguage } from '../lib/language-context.js'

// Keep the ranking tied to its source date, independent of the practice watchlist.
const assets = [
  [
    'BTC',
    'Bitcoin',
    'Digital money transferred directly between addresses. Its supply is capped at 21 million.',
    'Dinero digital que se transfiere entre direcciones. Su emisión está limitada a 21 millones.',
  ],
  [
    'ETH',
    'Ether',
    'Pays for activity on Ethereum, from sending tokens to running applications.',
    'Paga las operaciones en Ethereum, desde enviar tokens hasta ejecutar aplicaciones.',
  ],
  [
    'USDT',
    'Tether',
    'Aims to track one US dollar. Its value depends in part on the issuer’s reserves.',
    'Busca mantener el valor de un dólar. Depende en parte de las reservas del emisor.',
  ],
  [
    'USDC',
    'USD Coin',
    'Another dollar stablecoin. Like USDT, it can trade below its target and lose value against the euro.',
    'Otra moneda estable vinculada al dólar. Al igual que USDT, puede perder la paridad y caer frente al euro.',
  ],
]
function Source({ href, children }) {
  return (
    <a
      className="inline-block text-sm font-semibold text-brand-emerald-soft underline underline-offset-4"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
    >
      {children} <span aria-hidden="true">↗</span>
    </a>
  )
}
export default function CryptoBasics({ onBack }) {
  const es = useLanguage().language === 'es'
  const label = (en, spanish) => (es ? spanish : en)
  const topics = [
    [
      label('Where do you buy and hold crypto?', '¿Dónde se compran y guardan las criptomonedas?'),
      label(
        'A broker can quote you a price. A spot exchange matches orders from buyers and sellers. Coinbase and Kraken are two examples. Compare the gap between buying and selling prices, trading fees, withdrawal costs and local eligibility.',
        'Un bróker puede ofrecerte un precio. Una plataforma al contado cruza órdenes de compra y venta. Coinbase y Kraken son dos ejemplos. Compara la diferencia entre precios de compra y venta, comisiones, costes de retirada y disponibilidad en tu país.',
      ),
      label(
        'If the platform holds the keys, you depend on it for withdrawals. With your own wallet, you control the keys. Never share your recovery phrase. Sending to the wrong address or network can be irreversible.',
        'Si la plataforma guarda las claves, dependes de ella para retirar fondos. Con una billetera propia, tú controlas las claves. Nunca compartas la frase de recuperación. Un envío a la red o dirección equivocada puede ser irreversible.',
      ),
      [
        ['Coinbase', 'https://www.coinbase.com/explore'],
        ['Kraken', 'https://www.kraken.com/pro/spot/market-depth'],
      ],
    ],
    [
      label('How does ETH staking work?', '¿Cómo funciona el staking de ETH?'),
      label(
        'Validators commit ETH to help check transactions and secure Ethereum. Running your own validator requires at least 32 ETH. Pools accept smaller amounts but add fees and exposure to operators or software errors.',
        'Los validadores comprometen ETH para verificar operaciones y proteger Ethereum. Un validador propio requiere al menos 32 ETH. Los grupos admiten menos, pero añaden comisiones y riesgos del operador o del software.',
      ),
      label(
        'Rewards vary. Downtime can cost you ETH, serious rule violations can destroy part of your stake, and exits can take time. Even with 3% more ETH, a 20% price fall leaves you down 17.6% before fees.',
        'Las recompensas varían. La inactividad puede costarte ETH, infringir las reglas puede suponer perder parte del capital y salir puede llevar tiempo. Incluso con un 3 % más de ETH, una caída del precio del 20 % te deja un 17,6 % abajo antes de gastos.',
      ),
      [['Ethereum', 'https://ethereum.org/' + (es ? 'es/' : '') + 'staking/']],
    ],
    [
      label('Why do memecoins swing so much?', '¿Por qué fluctúan tanto las memecoins?'),
      label(
        'Tokens inspired by internet jokes, such as Dogecoin, often move with social attention. A handful of large holders can dominate supply. When buyers vanish, the last price on the screen may be impossible to get.',
        'Las monedas inspiradas en bromas de internet, como Dogecoin, suelen moverse con la atención en redes. Pocas personas pueden concentrar gran parte de la oferta. Si desaparecen los compradores, quizás no puedas vender al último precio indicado.',
      ),
      label(
        'An 80% drop takes €100 to €20. Getting back to €100 then requires a 400% gain.',
        'Una caída del 80 % convierte 100 € en 20 €. Para volver a 100 € hace falta una subida del 400 %.',
      ),
      [['SEC', 'https://www.sec.gov/newsroom/speeches-statements/staff-statement-meme-coins']],
    ],
    [
      label('Can I use a stockbroker instead?', '¿Puedo usar mi bróker de bolsa?'),
      label(
        'An index measures a basket. You can buy shares of a product that tracks it through an eligible broker. One US example is Hashdex (NCIQ). Other exchange-traded products (ETPs) follow just Bitcoin or Ether. Availability depends on your country and broker.',
        'Un índice mide una cesta. Puedes comprar participaciones de un producto que lo replique a través de un bróker que lo ofrezca. Un ejemplo en EE. UU. es Hashdex (NCIQ). Otros productos cotizados (ETP) siguen solo a Bitcoin o Ether. La disponibilidad depende del país y del bróker.',
      ),
      label(
        'You hold a security without managing a wallet. Crypto trades around the clock, so the product can reopen far from its last close. Check holdings, fees, currency, custody and tracking differences in the prospectus. The risk of loss remains.',
        'Tienes un valor cotizado sin gestionar una billetera. Las criptomonedas cotizan las 24 horas, así que el producto puede abrir lejos del cierre anterior. Revisa en el folleto la composición, comisiones, divisa, custodia y diferencias de seguimiento. El riesgo de pérdida se mantiene.',
      ),
      [
        ['Hashdex · NCIQ', 'https://hashdex-etfs.com/NCIQ'],
        [
          'Investor.gov',
          'https://www.investor.gov/introduction-investing/general-resources/news-alerts/alerts-bulletins/investor-bulletins/ETPBulletinSeptember2024',
        ],
      ],
    ],
  ]
  const panel = 'rounded-2xl border border-brand-line bg-brand-panel p-5 sm:p-6'
  return (
    <section
      aria-labelledby="crypto-basics-title"
      className="mx-auto max-w-4xl mt-5 space-y-4 leading-relaxed"
    >
      <button
        type="button"
        className="glass-secondary min-h-11 px-4 text-sm font-semibold"
        onClick={onBack}
      >
        <span aria-hidden="true">←</span> {label('Back to Learn', 'Volver a Aprende')}
      </button>
      <h2 tabIndex={-1} id="crypto-basics-title" className="text-2xl font-bold">
        {label('Crypto essentials', 'Guía de criptomonedas')}
      </h2>
      <aside className="rounded-2xl border border-rose-400/50 bg-rose-400/10 px-5 py-4">
        <strong>{label('Ultra-high risk', 'Riesgo extremadamente alto')}</strong>
        <p>
          {label(
            'You could lose your entire investment, even without leverage. These examples are for education only.',
            'Puedes perder toda tu inversión, incluso sin apalancamiento. Estos ejemplos son solo educativos.',
          )}
        </p>
      </aside>
      <p>
        {label(
          'A cryptocurrency is a digital asset. Imagine sending Bitcoin to a friend. Your wallet signs the transfer and computers on the network check it and record it in a shared ledger called a blockchain. Holding a coin generally gives you no ownership in a company.',
          'Una criptomoneda es un activo digital. Imagina que envías bitcoin a un amigo. Tu billetera firma el envío y los equipos de la red lo verifican y registran en un libro compartido llamado cadena de bloques. Tener una moneda generalmente no te hace socio de una empresa.',
        )}
      </p>
      <article className={panel}>
        <h3 className="text-xl font-bold">
          {label('Top four by market cap', 'Las cuatro mayores por capitalización')}
        </h3>
        <p className="text-sm text-brand-muted">
          {label(
            '20 Dec 2026 · Price × circulating supply. Rankings change.',
            '20 dic 2026 · Precio × unidades en circulación. El orden cambia.',
          )}
        </p>
        <dl className="grid sm:grid-cols-2 gap-4 my-4">
          {assets.map(([ticker, name, en, spanish]) => (
            <div key={ticker} className="border-t border-brand-line pt-3">
              <dt className="font-bold">
                <span className="text-brand-emerald-soft">{ticker}</span> · {name}
              </dt>
              <dd className="text-sm mt-1">{label(en, spanish)}</dd>
            </div>
          ))}
        </dl>
        <Source href="https://coinmarketcap.com/historical/20261220/">
          CoinMarketCap · {label('Snapshot', 'Datos históricos')}
        </Source>
      </article>
      {topics.map(([title, intro, detail, links]) => (
        <details key={links[0][0]} className={panel}>
          <summary className="cursor-pointer font-bold">{title}</summary>
          <p className="mt-3">{intro}</p>
          <p className="mt-3">{detail}</p>
          <div className="mt-3 flex flex-wrap gap-4">
            {links.map(([name, url]) => (
              <Source key={name} href={url}>
                {name}
              </Source>
            ))}
          </div>
        </details>
      ))}
    </section>
  )
}
