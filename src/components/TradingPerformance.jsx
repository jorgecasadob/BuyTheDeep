import { useEffect, useMemo, useRef, useState } from 'react'
import { formatHoldingDays, formatPercentage, formatReturn, localDate, performanceYears, returnChartScale, tradingPerformance } from '../lib/trading-log.js'

const picker='mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-brand-line bg-neutral-950 px-3 py-2 text-base text-neutral-200 focus:border-brand-emerald-soft focus:outline-none'
const monthOptions=Array.from({length:12},(_,i)=>[String(i+1).padStart(2,'0'),new Date(Date.UTC(2020,i,1)).toLocaleDateString('en-US',{month:'long',timeZone:'UTC'})])
const color=value=>value==null?'text-neutral-200':value>0?'text-brand-emerald-soft':value<0?'text-rose-400':'text-neutral-200'
const countLabel=count=>count+' '+(count===1?'trade':'trades')
function periodLabel(key,grouping,short=false){
  if(grouping==='year')return key
  const date=new Date(key+(grouping==='month'?'-01':'')+'T00:00:00Z')
  return date.toLocaleDateString('en-US',grouping==='month'
    ?{month:short?'short':'long',year:short?'2-digit':'numeric',timeZone:'UTC'}
    :{...(short?{day:'numeric'}:{month:'short',day:'numeric',year:'numeric'}),timeZone:'UTC'})
}
function Metric({label,value,detail,tone='text-neutral-100'}){
  return <div className="min-w-0 rounded-xl border border-brand-line bg-neutral-950 p-3 sm:p-4">
    <dt className="text-xs leading-snug text-brand-muted">{label}</dt>
    <dd className={'mt-1.5 break-words text-xl font-bold tabular-nums sm:text-2xl '+tone}>{value}</dd>
    {detail&&<dd className="mt-1 break-words text-xs text-neutral-400">{detail}</dd>}
  </div>
}
export function PerformanceChart({periods,grouping}){
  const [picked,setPicked]=useState(null)
  const scrollRef=useRef(null)
  const latestKey=periods.at(-1)?.key
  useEffect(()=>{
    const view=scrollRef.current
    if(view)view.scrollLeft=view.scrollWidth-view.clientWidth
  },[latestKey,grouping])
  const active=periods.find(p=>p.key===picked)??periods.at(-1)
  if (!active)return <p className="rounded-lg border border-brand-line bg-neutral-950 p-5 text-center text-sm text-neutral-400">Close a position in this period to see performance here.</p>
  const scale=returnChartScale(periods)
  return <div className="rounded-xl border border-brand-line bg-neutral-950 p-3 sm:p-4">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <div>
        <h3 className="text-sm font-semibold">Average return over time</h3>
        <p className="mt-1 text-xs text-brand-muted">{periodLabel(active.key,grouping)} · {countLabel(active.count)}</p>
      </div>
      <span className={'text-2xl font-bold tabular-nums '+color(active.average)}>{formatReturn(active.average)}</span>
    </div>
    <div className="mt-4 grid grid-cols-[minmax(3.2rem,auto)_minmax(0,1fr)] items-start gap-2" role="group" aria-label="Average reported returns by period">
      <div className="relative h-40 min-w-0 text-[10px] tabular-nums text-brand-muted" aria-hidden="true">
        <span className="absolute right-0 top-0">{formatReturn(scale.max)}</span>
        {scale.zero>12&&scale.zero<88&&<span className="absolute right-0 -translate-y-1/2" style={{top:scale.zero+'%'}}>0%</span>}
        <span className="absolute bottom-0 right-0">{formatReturn(scale.min)}</span>
      </div>
      <div ref={scrollRef} className="min-w-0 overflow-x-auto pb-2">
        <div className="relative flex w-full" style={{minWidth:periods.length*42+'px'}}>
          <div className="pointer-events-none absolute inset-x-0 top-0 h-40" aria-hidden="true"><div className="absolute inset-x-0 border-t border-brand-line" style={{top:scale.zero+'%'}}/><div className="absolute inset-x-0 top-0 border-t border-dashed border-brand-line"/><div className="absolute inset-x-0 bottom-0 border-t border-dashed border-brand-line"/></div>
          {periods.map(period=>{
            const bar=scale.bar(period.average), selected=active.key===period.key
            return <button key={period.key} type="button" onClick={()=>setPicked(period.key)} aria-pressed={selected}
              aria-label={periodLabel(period.key,grouping)+': '+formatReturn(period.average)+' average, '+countLabel(period.count)}
              className={'relative min-w-[38px] flex-1 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-brand-gold hover:bg-white/5 '+(selected?'bg-white/5':'')}>
              <span className="relative block h-40" aria-hidden="true">
                <span className={'absolute left-1/4 w-1/2 rounded-sm '+(period.average>0?'bg-brand-emerald':period.average<0?'bg-rose-400':'bg-neutral-400')+(selected?' opacity-100':' opacity-70')}
                  style={{top:bar.top+'%',height:period.average===0?'2px':bar.height+'%',...(period.average===0?{transform:'translateY(-1px)'}:{})}}/>
              </span>
              <span className={'mt-1 block px-1 text-[10px] font-medium '+(selected?'text-neutral-100':'text-brand-muted')} aria-hidden="true">{periodLabel(period.key,grouping,true)}</span>
            </button>
          })}
        </div>
      </div>
    </div>
    <p className="mt-2 text-xs text-brand-muted">Select a bar for details. {grouping==='year'?'Annual':grouping==='month'?'Monthly':'Daily'} averages; periods without closures are omitted.</p>
    <details className="mt-3 border-t border-brand-line pt-3">
      <summary className="cursor-pointer text-xs font-medium text-neutral-300">View period results</summary>
      <div className="mt-2 max-h-80 overflow-auto">
        <table className="w-full text-left text-xs tabular-nums">
          <thead className="text-brand-muted"><tr><th scope="col" className="py-2 pr-2">Period</th><th scope="col" className="p-2 text-right">Trades</th><th scope="col" className="py-2 pl-2 text-right">Avg. return</th></tr></thead>
          <tbody>{periods.map(p=><tr key={p.key} className="border-t border-brand-line"><th scope="row" className="py-2 pr-2 font-medium text-neutral-300">{periodLabel(p.key,grouping)}</th><td className="p-2 text-right">{p.count}</td><td className={'py-2 pl-2 text-right font-medium '+color(p.average)}>{formatReturn(p.average)}</td></tr>)}</tbody>
        </table>
      </div>
    </details>
  </div>
}

export default function TradingPerformance({rows,mode,onModeChange,loading,error,limited}){
  const [year,setYear]=useState('all')
  const [month,setMonth]=useState('all')
  const today=localDate()
  const practice=mode==='practice'
  const years=useMemo(()=>performanceYears(rows,practice,today),[rows,practice,today])
  const activeYear=year
  const availableYears=years.includes(year)||year==='all'?years:[...years,year].sort((a,b)=>b.localeCompare(a))
  const activeMonth=activeYear==='all'?'all':month
  const summary=useMemo(()=>tradingPerformance(rows,{practice,year:activeYear,month:activeMonth,today}),[rows,practice,activeYear,activeMonth,today])
  function chooseMode(next){
    if(next===mode)return
    setYear('all');setMonth('all');onModeChange(next)
  }
  const isReady=!loading&&!error
  return <section className="space-y-4 rounded-xl border border-brand-line bg-brand-panel p-4 sm:p-5" aria-labelledby="trading-performance-heading">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 id="trading-performance-heading" className="text-lg font-semibold">Trading performance</h2>
      <div className="flex gap-1 rounded-full border border-brand-line bg-neutral-950 p-1" role="group" aria-label="Position type">
        {[['actual','Actual'],['practice','Practice']].map(([value,label])=><button key={value} type="button" aria-pressed={mode===value} className="glass-segment min-h-11 px-4 py-2 text-xs font-semibold text-neutral-300" onClick={()=>chooseMode(value)}>{label}</button>)}
      </div>
    </div>
    {practice&&<p className="text-xs text-amber-300">Practice results only · Separate from actual positions.</p>}
    <div className="grid grid-cols-2 gap-3 sm:max-w-sm">
      <label className="min-w-0 text-xs font-medium text-brand-muted" htmlFor="performance-year">Year<select id="performance-year" className={picker} value={activeYear} onChange={event=>{setYear(event.target.value);setMonth('all')}} disabled={!isReady}><option value="all">All time</option>{availableYears.map(y=><option key={y} value={y}>{y}</option>)}</select></label>
      <label className="min-w-0 text-xs font-medium text-brand-muted" htmlFor="performance-month">Month<select id="performance-month" className={picker+' disabled:opacity-50'} value={activeMonth} onChange={event=>setMonth(event.target.value)} disabled={!isReady||activeYear==='all'}><option value="all">{activeYear==='all'?'All months':'Full year'}</option>{monthOptions.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
    </div>
    {!isReady?<p role="status" className="py-5 text-center text-sm text-neutral-400">{loading?'Loading trading performance…':'Performance unavailable until the Trading Log can be loaded.'}</p>:<>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Metric label="Average return" value={formatReturn(summary.average)} tone={color(summary.average)} detail="Equal weight per trade"/>
        <Metric label="Win rate" value={formatPercentage(summary.winRate)} detail={summary.closed?summary.positive+' profitable / '+summary.closed+' closed':'No closed positions'}/>
        <Metric label="Avg. holding period" value={formatHoldingDays(summary.averageHoldingDays)} detail={summary.holdingCount<summary.closed?'Based on available dates':undefined}/>
        <Metric label="Closed positions" value={summary.closed} detail={summary.positive+' wins · '+summary.negative+' losses · '+summary.flat+' flat'}/>
        <Metric label="Best trade" value={formatReturn(summary.best?.returnPct)} tone={color(summary.best?.returnPct)} detail={summary.best?.symbol}/>
        <Metric label="Worst trade" value={formatReturn(summary.worst?.returnPct)} tone={color(summary.worst?.returnPct)} detail={summary.worst?.symbol}/>
      </dl>
      <PerformanceChart key={mode+'-'+activeYear+'-'+activeMonth} periods={summary.periods} grouping={summary.grouping}/>
      <p className="text-xs leading-relaxed text-brand-muted">Self-reported closed positions, grouped by closing date. Win rate includes flat trades in the denominator. Average return is not portfolio ROI; no investment amounts are collected.{limited?' Only the latest 2,000 loaded entries are covered.':''}</p>
    </>}
  </section>
}
