import Metric from './components/Metric.jsx'
import { strategy } from './config/strategy.js'

const criteria = [
  ['Market cap', '$10B+'],
  ['Institutional ownership', '> 50%'],
  ['Valuation', 'Sector-relative P/E'],
  ['Price range', '52 weeks'],
  ['Trend', '21-day EMA'],
  ['Financial health', 'Profit, cash flow and debt'],
  ['Volatility', 'Price movement and risk'],
]

export default function App() {
  return (
    <div className="min-h-dvh bg-[#0b0c0d] text-neutral-100">
      <header className="border-b border-neutral-800">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
          <div className="flex items-center gap-3">
            <span className="text-3xl leading-none font-black tracking-tighter">BUY<span className="text-emerald-400">.</span></span>
            <span className="hidden border-l border-neutral-800 pl-3 text-xs text-neutral-400 sm:block">Investment intelligence</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-amber-300" role="status">
            <span className="size-2 rounded-full bg-amber-400" aria-hidden="true" />
            Data not connected
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-9 sm:px-8 sm:py-12">
        <section aria-labelledby="scanner-title">
          <h1 id="scanner-title" className="text-3xl font-semibold tracking-tight sm:text-4xl">Opportunity scanner</h1>
          <p className="mt-2 text-sm text-neutral-400">{strategy.universe} · US equities</p>
          <dl className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Metric label="Stocks scanned" value="—" note="Awaiting market data" />
            <Metric label="Strategy matches" value="—" note="Scan not yet run" />
            <Metric label="Last updated" value="—" note="No market snapshot" />
          </dl>
          <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            <section aria-labelledby="results-title" className="rounded-xl border border-neutral-800 bg-[#101112]">
              <div className="border-b border-neutral-800 px-5 py-4">
                <h2 id="results-title" className="font-semibold">Scanner results</h2>
              </div>
              <div className="flex min-h-64 flex-col items-center justify-center px-6 py-10 text-center">
                <div className="mb-4 flex size-11 items-center justify-center rounded-full border border-dashed border-neutral-600 text-lg text-neutral-500" aria-hidden="true">⌁</div>
                <h3 className="font-semibold">No market data available</h3>
                <p className="mt-2 max-w-xs text-sm leading-6 text-neutral-400">Connect the data provider and run the first scan to see eligible stocks here.</p>
              </div>
            </section>
            <section aria-labelledby="criteria-title" className="rounded-xl border border-neutral-800 bg-[#101112]">
              <div className="border-b border-neutral-800 px-5 py-4">
                <h2 id="criteria-title" className="font-semibold">Strategy criteria</h2>
              </div>
              <dl className="divide-y divide-neutral-800 px-5">
                {criteria.map(([label, value]) => (
                  <div key={label} className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-3 text-sm">
                    <dt className="text-neutral-400">{label}</dt>
                    <dd className="font-medium text-neutral-200">{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="px-5 pb-4 pt-2 text-xs text-neutral-500">Provisional thresholds · pending validation and backtest.</p>
            </section>
          </div>
        </section>
        <footer className="mt-9 border-t border-neutral-800 pt-4 text-xs leading-relaxed text-neutral-500">Development build · Research screening only · No live data or investment signals.</footer>
      </main>
    </div>
  )
}
