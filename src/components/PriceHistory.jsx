import { apiFetch } from '../lib/auth-client.js'
import { useEffect, useMemo, useRef, useState } from 'react'

const amount = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
const dateLabel = d => new Date(d+'T00:00:00Z').toLocaleDateString('en-US', { year:'numeric', month:'short', day:'numeric', timeZone:'UTC' })
const HEIGHT=272, L=58, R=16, T=14, B=34
const PH=HEIGHT-T-B
const money=(price,currency)=>`${currency==='USD'?'$':''}${amount.format(price)}`

function HistoryLine({ data, currency }) {
  const [hover,setHover] = useState(null)
  const [width,setWidth] = useState(720)
  const chartRef=useRef(null)
  useEffect(()=>{
    const element=chartRef.current
    if(!element || typeof ResizeObserver==='undefined')return
    const observer=new ResizeObserver(([entry])=>setWidth(Math.max(240,Math.round(entry.contentRect.width))))
    observer.observe(element)
    return()=>observer.disconnect()
  },[])
  const WIDTH=width, PW=WIDTH-L-R
  const points = data.points
  const { coordinates, path, min, max, span, peak, change } = useMemo(()=>{
    const prices=points.map(p=>p.price)
    const min=Math.min(...prices)
    const max=Math.max(...prices)
    const lo=Math.max(0,min-(max-min || max)*.06)
    const hi=max+(max-min || max)*.06
    const start=Date.parse(points[0].date), end=Date.parse(points.at(-1).date)
    const coordinates=points.map(p=>({x:L+PW*(Date.parse(p.date)-start)/(end-start),y:T+PH*(hi-p.price)/(hi-lo)}))
    return {coordinates,path:coordinates.map((p,i)=>`${i?'L':'M'}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' '),min:lo,max:hi,span:end-start,peak:max,change:(points.at(-1).price/points[0].price-1)*100}
  },[points,PW])
  const active=hover==null?points.length-1:Math.min(hover,points.length-1)
  const current=points[active]
  const pos=coordinates[active]
  const latest=points.at(-1)
  const lastPos=coordinates.at(-1)
  const labels=[0,.25,.5,.75,1]
  const xLabels=width<480?[0,.5,1]:labels
  function move(event){
    const bounds=event.currentTarget.getBoundingClientRect()
    const x=(event.clientX-bounds.left)/bounds.width*WIDTH
    let left=0,right=coordinates.length-1
    while(left<right){const mid=Math.floor((left+right)/2);if(coordinates[mid].x<x)left=mid+1;else right=mid}
    if(left>0&&Math.abs(coordinates[left-1].x-x)<Math.abs(coordinates[left].x-x))left--
    setHover(left)
  }
  return <div>
    <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <span className="text-2xl font-semibold tabular-nums">{money(current.price,currency)}</span>
      <span className="text-sm text-neutral-400">{dateLabel(current.date)} · {hover===null?'Last available close':'Historical close'}</span>
    </div>
    <div className="mt-3 rounded-lg border border-brand-line bg-neutral-950 px-1 py-2 sm:px-2">
      <div ref={chartRef}><svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="block h-auto w-full touch-pan-y" role="img" aria-label={`Historical closing price line from ${dateLabel(data.from)} to ${dateLabel(data.to)}. Last close ${money(latest.price,currency)}.`} onPointerMove={move} onPointerDown={move} onPointerLeave={()=>setHover(null)}>
        {labels.map(f=>{const y=T+f*PH;return <g key={f}><line x1={L} x2={WIDTH-R} y1={y} y2={y} stroke="var(--color-brand-line)" strokeDasharray="3 5"/><text x={L-7} y={y+4} fill="var(--color-brand-muted)" fontSize="12" textAnchor="end">{money(max-f*(max-min),currency)}</text></g>})}
        {xLabels.map(f=>{const x=L+f*PW;const d=new Date(Date.parse(data.from)+span*f);return <text key={f} x={x} y={HEIGHT-10} textAnchor={f===0?'start':f===1?'end':'middle'} fontSize="12" fill="var(--color-brand-muted)">{span>2*365*86400000?d.getUTCFullYear():d.toLocaleDateString('en-US',{month:'short',year:'2-digit',timeZone:'UTC'})}</text>})}
        <path d={path} fill="none" stroke="var(--color-brand-gold)" strokeWidth="2.1" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke"/>
        <circle cx={lastPos.x} cy={lastPos.y} r="3.5" fill="var(--color-brand-gold)"/>
        {hover!==null&&<g><line x1={pos.x} x2={pos.x} y1={T} y2={HEIGHT-B} stroke="#a3a3a3" strokeDasharray="4 4"/><circle cx={pos.x} cy={pos.y} r="5" stroke="var(--color-brand-panel)" strokeWidth="2" fill="var(--color-brand-gold)"/></g>}
      </svg></div>
    </div>
    <dl className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
      <div><dt className="text-brand-muted">First available close</dt><dd className="mt-1 font-semibold">{money(points[0].price,currency)}</dd></div>
      <div><dt className="text-brand-muted">Highest close in range</dt><dd className="mt-1 font-semibold">{money(peak,currency)}</dd></div>
      <div><dt className="text-brand-muted">Below highest close</dt><dd className="mt-1 font-semibold">{amount.format((1-latest.price/peak)*100)}%</dd></div>
      <div><dt className="text-brand-muted">Price change in range</dt><dd className={`mt-1 font-semibold ${change>=0?'text-brand-emerald-soft':'text-rose-300'}`}>{change>=0?'+':''}{amount.format(change)}%</dd></div>
    </dl>
    <p className="mt-3 text-xs text-brand-muted">Available history: {dateLabel(data.from)} – {dateLabel(data.to)} · {points.length.toLocaleString()} closing prices · {data.source}. {data.simulated ? 'Fictional price series for demonstration only.' : 'No prices are extrapolated; history may be limited by listing date or plan.'}</p>
  </div>
}

export default function PriceHistory({ symbol, currency }) {
  const [result,setResult]=useState(null)
  const [error,setError]=useState('')
  const [retry,setRetry]=useState(0)
  useEffect(()=>{
    const controller=new AbortController()
    let alive=true
    apiFetch(`/api/history?symbol=${encodeURIComponent(symbol)}`,{signal:controller.signal})
      .then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d.message||'Price history unavailable.');return d})
      .then(d=>{if(alive){if(d.symbol!==symbol||!Array.isArray(d.points)||d.points.length<2)throw new Error('Insufficient historical prices.');setResult(d);setError('')}})
      .catch(e=>{if(alive&&e.name!=='AbortError')setError(e.message||'Price history unavailable.')})
    return()=>{alive=false;controller.abort()}
  },[symbol,retry])
  return <section className="rounded-xl border border-brand-line bg-brand-panel p-5" aria-labelledby="price-history-heading">
    <h3 id="price-history-heading" className="font-semibold">Historical price action</h3>
    <p className="mt-1 text-xs text-neutral-400">Maximum available range, up to 20 years · Daily closing prices</p>
    {result?<HistoryLine data={result} currency={currency}/>:error?<div className="mt-4 text-sm text-amber-300" role="alert">{error} <button type="button" onClick={()=>{setError('');setRetry(x=>x+1)}} className="underline">Retry</button></div>:<p className="py-12 text-center text-sm text-neutral-400" role="status">Loading historical prices…</p>}
  </section>
}
