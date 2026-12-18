import { assets } from '../lib/crypto.js'
import { useLanguage } from '../lib/language-context.js'

function Trend({ series }) {
  const low = Math.min(...series),
    spread = Math.max(...series) - low
  const points = series
    .map((value, i) => [i, 54 - (50 * (value - low)) / (spread || 1)].join(','))
    .join(' ')
  return (
    <svg aria-hidden="true" className="w-full text-brand-emerald" viewBox="0 0 364 58">
      <polyline
        points={points}
        fill="none"
        stroke="currentColor"
        strokeLinejoin="round"
        strokeWidth="1.6"
      />
    </svg>
  )
}

export default function Crypto() {
  const { t, locale } = useLanguage()
  const dollars = new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD' })
  const pct = new Intl.NumberFormat(locale, {
    style: 'percent',
    maximumFractionDigits: 1,
    signDisplay: 'exceptZero',
  })
  return (
    <section className="mt-6 space-y-4">
      <p className="text-sm text-neutral-300">
        {t(
          'Five selected assets, shown with fictional prices. Each chart covers 365 simulated daily closes. A minus sign means the price is below that reference. A drop alone is no reason to buy.',
        )}
      </p>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {assets.map((asset) => (
          <article
            key={asset.symbol}
            className="space-y-4 rounded-2xl border border-brand-line bg-brand-panel p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-bold">
                {asset.symbol}{' '}
                <span className="text-xs font-normal text-neutral-400">
                  {asset.symbol !== asset.name && asset.name}
                </span>
              </h2>
              <strong>{dollars.format(asset.price)}</strong>
            </div>
            <Trend series={asset.series} />
            <dl className="space-y-2 text-sm">
              {[
                [t('vs 50-day average'), asset.short],
                [t('vs 200-day average'), asset.long],
                [t('vs simulated high'), asset.high],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-2">
                  <dt className="text-neutral-400">{label}</dt>
                  <dd className="font-semibold tabular-nums">{pct.format(value)}</dd>
                </div>
              ))}
            </dl>
          </article>
        ))}
      </div>
    </section>
  )
}
