import { apiFetch } from '../lib/auth-client.js'
import { useEffect, useState } from 'react'

const fmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
const n = (v, suffix = '') => Number.isFinite(v) ? fmt.format(v) + suffix : '—'
const cash = (v, short = false) => Number.isFinite(v) ? '$' + (short ? compact : fmt).format(v) : '—'
const terminal = s => ['complete', 'stopped'].includes(s)

async function snapshot(method, signal) {
  const res = await apiFetch('/api/scan', { method, signal })
  const data = await res.json()
  if (!res.ok) throw new Error(data.message || 'Scanner unavailable.')
  if (!Array.isArray(data.rows)) throw new Error('Invalid scanner response.')
  return data
}

function Opportunity({ row, index, onViewReport, onLogPosition }) {
  const { analysis, quote } = row
  const { metrics, score } = analysis
  const confirmed = score.state === 'passes-gates'
  return (
    <article className="rounded-xl border border-neutral-800 bg-[#101112] p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-1 text-xs tabular-nums text-neutral-500" aria-label={`Rank ${index+1}`}>{String(index+1).padStart(2,'0')}</span>
          <div className="min-w-0">
            <h3 className="font-bold text-lg leading-tight">{row.symbol}</h3>
            <p className="text-xs text-neutral-400 truncate">{analysis.profile.name || quote.name}</p>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-semibold tabular-nums text-lg">{cash(quote.price)}</p>
          <p className="text-xs text-emerald-400">{n(row.discount,'%')} below 52W high</p>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg bg-neutral-950/80 p-3 text-xs">
        <div><dt className="text-neutral-500">Market cap</dt><dd className="mt-1 font-semibold tabular-nums">{cash(metrics.marketCap,true)}</dd></div>
        <div><dt className="text-neutral-500">Trailing P/E</dt><dd className="mt-1 font-semibold tabular-nums">{n(metrics.pe,'×')}</dd></div>
        <div><dt className="text-neutral-500">EMA21 deviation</dt><dd className="mt-1 font-semibold tabular-nums">{n(metrics.emaOffset,'%')}</dd></div>
        <div><dt className="text-neutral-500">ATR14</dt><dd className="mt-1 font-semibold tabular-nums">{n(metrics.atrPct,'%')}</dd></div>
      </dl>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-bold tabular-nums">{n(score.earnedPoints)}/{score.availablePoints}</span>
          <span className="text-xs text-neutral-400">alignment</span>
          <span className={`rounded px-2 py-1 text-[11px] ${confirmed ? 'bg-emerald-950 text-emerald-300' : 'bg-amber-950/60 text-amber-300'}`}>{confirmed ? 'Checks passed' : 'Provisional'}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={()=>onLogPosition(quote)} className="min-h-11 rounded-lg border border-neutral-700 px-3 py-2 text-sm font-medium text-neutral-200 hover:bg-neutral-800">Log position</button>
          <button type="button" onClick={()=>onViewReport(analysis)} className="min-h-11 rounded-lg border border-neutral-700 px-3 py-2 text-sm font-medium text-emerald-400 hover:bg-neutral-800">Research →</button>
        </div>
      </div>
    </article>
  )
}

export default function OpportunityScanner({ demo=false, onViewReport, onLogPosition, onConnection }) {
  const [scan,setScan] = useState(null)
  const [count,setCount] = useState(10)
  const [error,setError] = useState('')
  const [retry,setRetry] = useState(0)
  useEffect(()=>{
    let active = true
    let timer
    const controller = new AbortController()
    async function refresh(start = false) {
      try {
        const data = await snapshot(start ? 'POST' : 'GET', controller.signal)
        if (!active) return
        setScan(data); setError('')
        if (data.rows.some(row=>row.quote)) onConnection()
        if (!terminal(data.stage)) timer = setTimeout(()=>refresh(), 1500)
        else timer = setTimeout(()=>refresh(true), 60_000)
      } catch (e) {
        if (active && e.name !== 'AbortError') setError(e.message || 'Unable to reach the scanner.')
      }
    }
    refresh(true)
    return ()=>{ active=false; clearTimeout(timer); controller.abort() }
  },[retry,onConnection])

  const universeSize = scan?.universeSize ?? (demo ? 24 : 70)
  const rows = scan?.rows || []
  const candidates = rows.filter(r=>r.analysis && ['incomplete','passes-gates'].includes(r.analysis.score.state))
  const covered = rows.filter(r=>r.quote && r.status !== 'unavailable').length
  const unavailable = rows.filter(r=>['error','unavailable'].includes(r.status)).length
  const shortlisted = rows.filter(r=>['shortlisted','analysed','analysis-error'].includes(r.status)).length
  const busy = !error && !terminal(scan?.stage)
  const extra = rows.filter(r=>r.status === 'shortlisted')
  const failed = rows.filter(r=>r.analysis?.score.state === 'fails-gates').length
  return (
    <section className="mt-6 space-y-5">
      <div className="rounded-xl border border-neutral-800 bg-[#101112] p-5">
        <div className="flex flex-wrap justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Large-cap universe</h2>
            <p className="mt-1 text-sm text-neutral-400">{universeSize} {demo ? 'fictional companies · Synthetic test scan' : 'curated US-listed companies · Automatic daily scan'}</p>
          </div>
          <div className="flex self-start rounded-lg border border-neutral-700 p-1 text-xs font-medium">
            {[10,20].map(v=><button key={v} type="button" onClick={()=>setCount(v)} aria-pressed={count===v} className={`rounded-md px-3 py-1.5 ${count===v?'bg-emerald-400 text-neutral-950':'text-neutral-400 hover:text-white'}`}>Top {v}</button>)}
          </div>
        </div>
        <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            ['Checked',`${scan?.completedQuotes || 0}/${universeSize}`],
            ['Usable quotes',covered],
            ['Price candidates',shortlisted],
            ['Analysed',`${scan?.completedAnalyses || 0}/${scan?.plannedAnalyses || 0}`],
          ].map(([label,value])=><div key={label} className="rounded-lg border border-neutral-800 bg-neutral-950 p-3"><p className="text-xs text-neutral-400">{label}</p><p className="mt-1 text-xl font-bold tabular-nums">{value}</p></div>)}
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
          <p role="status" className={busy?'text-emerald-300':'text-neutral-400'}>{error?'Scanner unavailable':!scan?'Starting scan…':scan.stage==='quotes'?'Checking the universe…':scan.stage==='analysis'?'Assessing financials and indicators…':scan.stage==='stopped'?'Partial scan · interrupted':'Scan complete'}</p>
          {scan?.finishedAt && <p className="text-neutral-500">Last scan: {new Date(scan.finishedAt).toLocaleString()}</p>}
        </div>
        {busy && <div className="mt-2 h-1.5 rounded-full bg-neutral-800" role="progressbar" aria-label="Quotes checked" aria-valuenow={scan?.completedQuotes || 0} aria-valuemax={universeSize}><div className="h-full rounded-full bg-emerald-400 transition-all" style={{width:`${(scan?.completedQuotes || 0)/(universeSize)*100}%`}}/></div>}
        {error && <p role="alert" className="mt-3 text-sm text-rose-300">{error} <button type="button" className="underline" onClick={()=>setRetry(r=>r+1)}>Retry connection</button></p>}
        {scan?.stopReason && <p className="mt-3 rounded-md bg-amber-950/40 p-3 text-xs text-amber-200">{scan.stopReason}</p>}
        <p className="mt-3 text-xs text-neutral-500">Initial screen: $10B+ market cap, at least 15% below the 52-week high. Up to 20 of the largest drawdowns undergo detailed analysis. {demo ? 'All values are generated examples. No market data or API quota is used.' : 'This is a curated universe, not the complete S&P 500 or Nasdaq-100. Results are shared for 24 hours within this local server.'}</p>
        {scan?.budget && <p className="mt-1.5 text-xs text-neutral-500">Local API calls: {scan.budget.used}/{scan.budget.limit} in the last 24 hours.{scan.nextScanAt && ` Next scan eligible ${new Date(scan.nextScanAt).toLocaleString()}.`}</p>}
        {scan && terminal(scan.stage) && <button type="button" onClick={()=>setRetry(r=>r+1)} className="mt-3 rounded-lg border border-neutral-700 px-3 py-2 text-xs font-semibold text-neutral-300 hover:bg-neutral-800">Check latest scan</button>}
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">Strategy candidates</h2>
        <p className="text-xs text-neutral-400">{Math.min(count,candidates.length)} of {candidates.length} assessed candidates</p>
      </div>
      {candidates.length ? <div className="grid gap-3 lg:grid-cols-2">{candidates.slice(0,count).map((row,i)=><Opportunity key={row.symbol} row={row} index={i} onViewReport={onViewReport} onLogPosition={onLogPosition}/>)}</div> : <div className="rounded-xl border border-neutral-800 bg-[#101112] p-6 text-center">
        <p className="font-semibold">{busy?'Finding opportunities…':'No assessed candidates yet'}</p>
        <p className="mt-1 text-sm text-neutral-400">{busy?'The scanner is checking market data before ranking companies.':'No analysed company passed the known mandatory checks, or data was unavailable.'}</p>
      </div>}
      <p className="text-xs text-neutral-500">{demo ? 'Illustrative ranking only, based on invented financials.' : 'Ranked by earned alignment points among companies without a known failed gate.'} Institutional ownership remains unverified. {extra.length>0&&`${extra.length} price candidates have not been fully analysed. `}{failed>0&&`${failed} analysed companies failed known gates. `}No candidate count, recovery or return is guaranteed.</p>
      {rows.length>0 && <details className="rounded-xl border border-neutral-800 bg-[#101112] p-5">
        <summary className="cursor-pointer font-semibold text-sm">Coverage &amp; exclusions · {unavailable} unavailable</summary>
        <div className="mt-3 divide-y divide-neutral-800">
          {rows.map(row=><div key={row.symbol} className="flex items-start justify-between gap-3 py-2.5 text-xs"><strong className="shrink-0">{row.symbol}</strong><span className="text-right text-neutral-400">{row.reason}</span></div>)}
        </div>
      </details>}
    </section>
  )
}
