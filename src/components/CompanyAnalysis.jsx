import PriceHistory from './PriceHistory.jsx'

const numberFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 })
const value = (n, formatter = numberFormat.format) => n == null ? '—' : formatter(n)
const pct = n => value(n, v => `${v > 0 ? '+' : ''}${numberFormat.format(v)}%`)
const ratio = n => value(n, v => `${numberFormat.format(v)}×`)

function Stat({ label, data, detail }) {
  return (
    <div className="min-w-0 rounded-lg border border-neutral-800 bg-neutral-950 p-3">
      <dt className="text-xs text-neutral-400">{label}</dt>
      <dd className="mt-1 break-words text-lg font-semibold tabular-nums">{data}</dd>
      {detail && <p className="mt-1 text-[11px] leading-relaxed text-neutral-500">{detail}</p>}
    </div>
  )
}

function GateList({ gates }) {
  const appearance = { pass: 'bg-emerald-950 text-emerald-300', fail: 'bg-rose-950 text-rose-300', unknown: 'bg-amber-950 text-amber-300' }
  const name = { pass: 'Pass', fail: 'Fail', unknown: 'Unknown' }
  return (
    <ul className="divide-y divide-neutral-800">
      {gates.map(gate => (
        <li key={gate.label} className="flex items-center justify-between gap-3 py-2.5">
          <div className="min-w-0"><p className="text-sm font-medium">{gate.label}</p><p className="mt-0.5 text-xs text-neutral-500">{gate.detail}</p></div>
          <span className={`shrink-0 rounded-md px-2 py-1 text-xs font-semibold ${appearance[gate.state]}`}>{name[gate.state]}</span>
        </li>
      ))}
    </ul>
  )
}

function Points({ score, showOwnership }) {
  const visibleParts = score.parts.filter(part => showOwnership || part.label !== 'Institutional ownership')
  return (
    <div className="rounded-xl border border-neutral-800 bg-[#101112] p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold">Provisional strategy alignment</h3>
          <div className="mt-2 text-4xl font-semibold tracking-tight tabular-nums">{numberFormat.format(score.earnedPoints)}<span className="text-xl text-neutral-500"> / {score.availablePoints}</span></div>
          <p className="mt-1 text-xs text-neutral-400">{score.availablePoints} of 100 possible points are assessable.</p>
        </div>
        <span className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${score.state === 'fails-gates' ? 'bg-rose-950 text-rose-300' : 'bg-amber-950 text-amber-300'}`}>
          {score.state === 'fails-gates' ? 'Fails required criteria' : score.state === 'incomplete' ? 'Incomplete assessment' : 'Criteria passed'}
        </span>
      </div>
      <div className="mt-5 space-y-3">
        {visibleParts.map(part => (
          <div key={part.label}>
            <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-1">
              <span className="text-xs text-neutral-300">{part.label}</span>
              <span className="text-xs font-medium tabular-nums text-neutral-200">{part.points == null ? 'Not assessed' : `${numberFormat.format(part.points)} / ${part.max}`}</span>
            </div>
            <div className="h-1.5 rounded-full bg-neutral-800">
              <div className="h-full rounded-full bg-emerald-400" style={{width: part.points == null ? '0%' : `${100 * part.points / part.max}%`}} />
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-neutral-500">{part.note}</p>
          </div>
        ))}
      </div>
      <p className="mt-4 border-t border-neutral-800 pt-3 text-xs leading-relaxed text-neutral-400">Provisional, unbacktested research score. It does not estimate the probability or timing of a recovery.</p>
    </div>
  )
}

function FinancialHistory({ financials, currency }) {
  const rows = [
    ['Revenue', 'revenue'], ['Net income', 'netIncome'], ['EBITDA', 'ebitda'],
    ['Free cash flow', 'freeCashFlow'], ['Operating cash flow', 'operatingCashFlow'],
    ['Total assets', 'assets'], ['Total liabilities', 'liabilities'],
    ['Total debt', 'debt'], ['Cash and equivalents', 'cash'],
  ]
  if (!financials.length) return <p className="text-sm text-neutral-400">No annual financial statements returned.</p>
  return (
    <div>
      <p className="mb-1.5 text-sm font-medium text-neutral-300">{financials.length} fiscal {financials.length === 1 ? 'year' : 'years'} · {financials.map(year => year.year).join(' · ')}</p>
      <p className="mb-4 text-xs text-neutral-400">{currency || 'Reported currency not established'} · compact financial amounts</p>
      {financials.length < 3 && <p className="mb-4 rounded-lg border border-amber-900/60 bg-amber-950/25 p-3 text-xs text-amber-200">The provider supplied fewer than three annual periods for this company. Missing years are not estimated.</p>}
      <div className="space-y-3 md:hidden">
        {financials.map(year => (
          <section key={year.year} aria-label={`Fiscal year ${year.year}`} className="rounded-lg border border-neutral-800 bg-neutral-950/60 p-4">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-1">
              <h4 className="text-base font-semibold">FY {year.year}</h4>
              <p className="text-xs text-neutral-500">{year.date || 'Fiscal year end not supplied'}</p>
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs tabular-nums">
              {rows.map(([label, key]) => (
                <div key={key} className="min-w-0">
                  <dt className="text-neutral-400">{label}</dt>
                  <dd className="mt-1 break-words font-semibold text-neutral-100">{value(year[key], compact.format)}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
      <div className="hidden md:block">
        <table className="w-full table-fixed text-left text-xs tabular-nums">
          <colgroup><col style={{width:'25%'}}/>{financials.map(year=><col key={year.year}/>)}</colgroup>
          <thead className="border-b border-neutral-800 text-neutral-400">
            <tr><th scope="col" className="py-2 pr-2">Metric</th>{financials.map(year => <th scope="col" className="px-1.5 py-2 text-right" key={year.year}>FY {year.year}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-neutral-800">
            {rows.map(([label, key]) => (
              <tr key={key}><th scope="row" className="py-2.5 pr-2 font-normal text-neutral-400">{label}</th>
                {financials.map(year => <td key={year.year} className="break-words px-1.5 py-2.5 text-right font-medium">{value(year[key], compact.format)}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )

}

export default function CompanyAnalysis({ report, onLogPosition }) {
  const { profile, quote, metrics, score, financials } = report
  const showOwnership = Number.isFinite(metrics.sharesOwned)
  const visibleGates = score.gates.filter(gate => showOwnership || !gate.label.startsWith('Institutional ownership'))
  const usd = profile.currency === 'USD' || quote.currency === 'USD'
  return (
    <section aria-labelledby="analysis-heading" className="mt-6 space-y-5">
      <div className="rounded-xl border border-neutral-800 bg-[#101112] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold tracking-wider text-emerald-400">{quote.symbol} · COMPANY ANALYSIS</p>
            <h2 id="analysis-heading" className="mt-1 text-2xl font-semibold">{profile.name}</h2>
            <p className="mt-1 text-xs text-neutral-400">{[profile.sector, profile.industry].filter(Boolean).join(' · ') || 'Sector unavailable'}</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-neutral-400">Quote price</p>
            <p className="text-2xl font-semibold tabular-nums">{value(quote.price, n => (usd ? '$' : '') + numberFormat.format(n))}</p>
          </div>
        </div>
        <button type="button" className="mt-4 min-h-11 rounded-lg border border-emerald-400 px-4 py-2 text-sm font-semibold text-emerald-400 hover:bg-emerald-950" onClick={()=>onLogPosition(quote)}>Log position</button>
        {profile.description && <details className="mt-4 text-sm text-neutral-300"><summary className="cursor-pointer text-neutral-400">About the company</summary><p className="mt-2 leading-6">{profile.description}</p></details>}
        <dl className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          <Stat label="Market capitalisation" data={value(metrics.marketCap, n => (usd ? '$' : '') + compact.format(n))}/>
          <Stat label="Trailing P/E" data={ratio(metrics.pe)}/>
          <Stat label="Historical median P/E" data={ratio(metrics.medianPe)} detail={`${metrics.peHistoryCount} positive annual ratios`}/>
          {showOwnership && <Stat label="Institutional ownership" data={value(metrics.sharesOwned, n => `${numberFormat.format(n)}%`)}/>}
          <Stat label="EMA 21" data={value(metrics.ema21)} detail={`Price deviation: ${pct(metrics.emaOffset)}`}/>
          <Stat label="ATR 14 as % of close" data={pct(metrics.atrPct)} detail="Daily volatility, not a recovery forecast"/>
          <Stat label="52-week drawdown" data={metrics.drawdown == null ? '—' : `-${numberFormat.format(metrics.drawdown)}%`}/>
          <Stat label="Distance from 52W low" data={pct(quote.fromLowPct)}/>
          <Stat label="Revenue growth YoY" data={pct(metrics.revenueGrowth)}/>
          <Stat label="Net debt / EBITDA" data={ratio(metrics.debtRatio)}/>
          <Stat label="Beta" data={value(profile.beta)}/>
          <Stat label="Daily history" data={`${metrics.historyCount} bars`} detail={metrics.lastDailyDate || 'No recent daily data'}/>
        </dl>
        <p className="mt-3 text-xs leading-relaxed text-neutral-500">{quote.source} · {quote.simulated ? 'Example date' : 'Market timestamp'}: {quote.marketTimestamp ? new Date(quote.marketTimestamp).toLocaleString() : quote.marketDate || 'not supplied'} · Analysis generated {new Date(report.analysedAt).toLocaleString()}{report.cached ? ' · Cached' : ''}.</p>
      </div>
      <PriceHistory key={quote.symbol} symbol={quote.symbol} currency={usd ? 'USD' : profile.currency || quote.currency}/>
      <div className="grid gap-5 lg:grid-cols-2">
        <Points score={score} showOwnership={showOwnership}/>
        <div className="rounded-xl border border-neutral-800 bg-[#101112] p-5">
          <h3 className="font-semibold">Screening checks</h3>
          <p className="mt-1 text-xs text-neutral-400">Checks with available data. A confirmed match requires all mandatory criteria.</p>
          <GateList gates={visibleGates}/>
          {!showOwnership && <p className="mt-3 border-t border-neutral-800 pt-3 text-xs leading-relaxed text-neutral-500">Institutional ownership is pending and excluded from the displayed checks. Assessment remains provisional.</p>}
          {report.issues.length > 0 && <p className="mt-3 text-xs text-amber-300">Unavailable datasets: {report.issues.map(issue => issue.dataset).join(', ')}.</p>}
        </div>
      </div>
      <div className="rounded-xl border border-neutral-800 bg-[#101112] p-5">
        <h3 className="mb-4 font-semibold">Five-year financial comparison</h3>
        <FinancialHistory financials={financials} currency={report.financialCurrency}/>
      </div>
    </section>
  )
}
