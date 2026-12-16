import { useEffect, useState } from 'react'
import { daysBetween, formatReturn, isDemoSymbol, localDate, originName, summarizeTrades, validateClosing, validateOpening } from '../lib/trading-log.js'
import { tradingLogStore } from '../lib/trading-log-store.js'

const field = 'mt-1.5 block min-w-0 w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2.5 text-base text-neutral-100 outline-none focus:border-emerald-400 disabled:opacity-50'
const action = 'min-h-11 rounded-lg bg-emerald-400 px-4 py-2.5 text-sm font-bold text-neutral-950 hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-50'
const secondary = 'min-h-11 rounded-lg border border-neutral-700 px-3 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-800 disabled:opacity-50'
const displayDate = value => value ? new Date(value+'T00:00:00').toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}) : '—'
const returnColor = n => Number(n)>0 ? 'text-emerald-400' : Number(n)<0 ? 'text-rose-400' : 'text-neutral-200'

function Notice({children, error=false}) {
  return <p role={error?'alert':'status'} className={'rounded-lg border p-3 text-xs leading-relaxed '+(error?'border-rose-900/70 bg-rose-950/30 text-rose-200':'border-emerald-900/60 bg-emerald-950/25 text-emerald-200')}>{children}</p>
}
function ShareChoice({checked,onChange,disabled=false}) {
  return <label className="flex items-start gap-2 text-xs leading-5 text-neutral-400">
    <input type="checkbox" checked={checked} disabled={disabled} onChange={event=>onChange(event.target.checked)} className="mt-1 size-4 shrink-0 accent-emerald-400"/>
    <span>Include this actual position's reported outcome in the project's combined statistics (optional).</span>
  </label>
}
function OpenPosition({demo,draft,account,store,onSaved,onClearDraft,disabled}) {
  const [symbol,setSymbol]=useState(draft?.symbol||'')
  const [openedOn,setOpenedOn]=useState(localDate)
  const [practice,setPractice]=useState(draft?.practice ?? demo)
  const [share,setShare]=useState(false)
  const [origin,setOrigin]=useState(draft?.origin||'manual')
  const [locked,setLocked]=useState(Boolean(draft))
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const fictional=isDemoSymbol(symbol)
  const actualPractice=practice||fictional
  function reset(){
    setSymbol('');setOpenedOn(localDate());setPractice(demo);setShare(false);setOrigin('manual');setLocked(false)
    onClearDraft?.()
  }
  async function submit(event){
    event.preventDefault()
    if(busy||disabled)return
    setBusy(true);setError('')
    try{
      const data=validateOpening({symbol,openedOn,practice:actualPractice,shareOutcome:share,origin})
      const saved=await store.open(account.id,data)
      if(!saved?.id)throw new Error('Unable to verify that the position was saved.')
      onSaved(saved)
      reset()
    }catch(err){setError(err.message||'Unable to save the position.')}
    finally{setBusy(false)}
  }
  return <form onSubmit={submit} className="space-y-4 rounded-xl border border-neutral-800 bg-[#101112] p-4 sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div><h2 className="text-lg font-semibold">Record an open position</h2><p className="mt-1 text-xs text-neutral-400">Record a decision you already made. No amount or broker connection required.</p></div>
      {locked&&<button type="button" className={secondary} onClick={reset} disabled={busy}>Clear selection</button>}
    </div>
    <div className="grid gap-3 sm:grid-cols-3">
      <label className="min-w-0 text-xs font-medium text-neutral-300" htmlFor="log-symbol">Stock symbol
        <input id="log-symbol" value={symbol} onChange={e=>{setSymbol(e.target.value.toUpperCase());if(isDemoSymbol(e.target.value)){setPractice(true);setShare(false)}}} readOnly={locked} required maxLength={15} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder={demo?'DEMO01 or NVDA':'NVDA'} disabled={busy||disabled} className={field}/>
      </label>
      <label className="min-w-0 text-xs font-medium text-neutral-300" htmlFor="log-opened">Opening date
        <input id="log-opened" type="date" min="1900-01-01" max={localDate()} value={openedOn} onChange={e=>setOpenedOn(e.target.value)} required disabled={busy||disabled} className={field}/>
      </label>
      <label className="min-w-0 text-xs font-medium text-neutral-300" htmlFor="log-type">Position type
        <select id="log-type" value={actualPractice?'practice':'actual'} onChange={e=>{setPractice(e.target.value==='practice');setShare(false)}} disabled={busy||disabled||fictional||(locked&&draft?.practice===true)} className={field}>
          <option value="actual">Actual position</option><option value="practice">Practice position</option>
        </select>
      </label>
    </div>
    {locked&&<p className="text-xs text-neutral-400">Source: {originName(origin)}{actualPractice?' · Fictional example; practice only.':''}</p>}
    {fictional&&!locked&&<p className="text-xs text-amber-300">Fictional symbols can only be logged as practice.</p>}
    {!actualPractice&&<ShareChoice checked={share} onChange={setShare} disabled={busy||disabled}/>}
    <details className="rounded-lg border border-neutral-800 px-3 py-2 text-xs leading-relaxed text-neutral-400">
      <summary className="min-h-8 cursor-pointer font-semibold text-neutral-300">How your log data is used</summary>
      <p className="mt-2">We store only the symbol, dates, source, position type, optional statistics preference and the return you report when closing. Other app users cannot read your entries. The database administrator maintains the service.</p>
      <p className="mt-2">You can choose to include closed actual positions in combined outcome statistics and change that choice or remove the record later. Practice positions are excluded. Results are self-reported, not broker-verified.</p>
    </details>
    {error&&<Notice error>{error}</Notice>}
    <button className={action+' w-full sm:w-auto'} disabled={busy||disabled||!symbol.trim()} type="submit">{busy?'Saving…':'Record position'}</button>
  </form>
}

function TradeCard({row,account,store,onUpdated,onRemoved}){
  const closed=row.closed_on!=null
  const [edit,setEdit]=useState(false)
  const [openedOn,setOpenedOn]=useState(row.opened_on)
  const [closedOn,setClosedOn]=useState(row.closed_on||localDate())
  const [reported,setReported]=useState(row.return_pct==null?'':String(row.return_pct))
  const [busy,setBusy]=useState(false)
  const [confirmRemove,setConfirmRemove]=useState(false)
  const [error,setError]=useState('')
  const days=daysBetween(row.opened_on,row.closed_on||localDate())
  function startEdit(){
    setOpenedOn(row.opened_on);setClosedOn(row.closed_on||localDate());setReported(row.return_pct==null?'':String(row.return_pct));setError('');setConfirmRemove(false);setEdit(true)
  }
  async function save(event){
    event.preventDefault()
    if(busy)return
    setBusy(true);setError('')
    try{
      const {opened_on}=validateOpening({symbol:row.symbol,openedOn,practice:row.practice,origin:row.origin})
      const fields={opened_on,...validateClosing({openedOn,closedOn,returnPct:reported})}
      const updated=await store.update(account.id,row.id,fields,{onlyOpen:!closed})
      if(!updated?.id)throw new Error('Unable to verify the updated position.')
      onUpdated(updated);setEdit(false)
    }catch(err){setError(err.message||'Unable to save the closing result.')}
    finally{setBusy(false)}
  }
  async function changeShare(value){
    setBusy(true);setError('')
    try{
      const updated=await store.update(account.id,row.id,{share_outcome:value})
      if(!updated?.id)throw new Error('Unable to verify your preference.')
      onUpdated(updated)
    }catch(err){setError(err.message||'Unable to save your preference.')}
    finally{setBusy(false)}
  }
  async function remove(){
    if(busy)return
    setBusy(true);setError('')
    try{
      const deleted=await store.remove(account.id,row.id)
      if(deleted?.id!==row.id)throw new Error('Unable to verify that the entry was removed.')
      onRemoved(row.id)
    }catch(err){setError(err.message||'Unable to remove the entry.')}
    finally{setBusy(false)}
  }
  return <article className="space-y-4 rounded-xl border border-neutral-800 bg-[#101112] p-4 sm:p-5" aria-label={row.symbol+' '+(closed?'closed':'open')+' position'}>
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h3 className="break-all text-xl font-bold">{row.symbol}</h3>
        <p className="mt-1 text-xs text-neutral-400">{originName(row.origin)} · {row.practice?'Practice':'Actual position'}</p>
      </div>
      <div className="shrink-0 text-right">
        {closed?<><p className={'text-2xl font-bold tabular-nums '+returnColor(row.return_pct)}>{formatReturn(row.return_pct)}</p><p className="mt-0.5 text-xs text-neutral-400">Reported return</p></>:<span className="rounded-md bg-emerald-950 px-2.5 py-1 text-xs font-semibold text-emerald-300">Open</span>}
      </div>
    </div>
    <dl className="grid grid-cols-3 gap-2 rounded-lg bg-neutral-950/75 p-3 text-xs">
      <div className="min-w-0"><dt className="text-neutral-500">Opened</dt><dd className="mt-1 font-semibold">{displayDate(row.opened_on)}</dd></div>
      <div className="min-w-0"><dt className="text-neutral-500">Closed</dt><dd className="mt-1 font-semibold">{displayDate(row.closed_on)}</dd></div>
      <div className="min-w-0"><dt className="text-neutral-500">Holding time</dt><dd className="mt-1 font-semibold">{days==null?'—':days+' '+(days===1?'day':'days')}</dd></div>
    </dl>
    {edit?<form onSubmit={save} className="space-y-3 rounded-lg border border-neutral-700 p-3">
      <h4 className="text-sm font-bold">{closed?'Correct closing result':'Record closure'}</h4>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="min-w-0 text-xs text-neutral-300" htmlFor={'open-'+row.id}>Opening date<input id={'open-'+row.id} type="date" className={field} min="1900-01-01" max={localDate()} value={openedOn} onChange={e=>setOpenedOn(e.target.value)} required disabled={busy}/></label>
        <label className="min-w-0 text-xs text-neutral-300" htmlFor={'close-'+row.id}>Closing date<input id={'close-'+row.id} type="date" className={field} min={openedOn} max={localDate()} value={closedOn} onChange={e=>setClosedOn(e.target.value)} required disabled={busy}/></label>
      </div>
      <label className="block text-xs text-neutral-300" htmlFor={'return-'+row.id}>Total reported return (%)<input id={'return-'+row.id} type="text" className={field} value={reported} onChange={e=>setReported(e.target.value)} placeholder="8 or -5.25" maxLength={14} required disabled={busy} autoComplete="off"/></label>
      <p className="text-xs text-neutral-400">Enter a positive, negative or zero percentage. If you sold in parts, enter the combined realised return for the whole position.</p>
      <div className="flex flex-wrap gap-2"><button type="submit" className={action} disabled={busy}>{busy?'Saving…':'Save closing result'}</button><button type="button" className={secondary} disabled={busy} onClick={()=>{setEdit(false);setError('')}}>Cancel</button></div>
    </form>:<div className="flex flex-wrap gap-2">
      <button type="button" disabled={busy} onClick={startEdit} className={closed?secondary:action}>{closed?'Edit result':'Close position'}</button>
      {confirmRemove?<div className="flex flex-1 flex-wrap items-center gap-2" role="group" aria-label="Confirm removing position">
        <span className="text-xs text-rose-300">Remove this record?</span><button type="button" disabled={busy} onClick={remove} className={secondary+' text-rose-300'}>Remove</button><button type="button" disabled={busy} onClick={()=>setConfirmRemove(false)} className={secondary}>Cancel</button>
      </div>:<button type="button" disabled={busy} onClick={()=>{setConfirmRemove(true);setError('')}} className={secondary}>Remove</button>}
    </div>}
    {!row.practice&&<ShareChoice checked={row.share_outcome===true} onChange={changeShare} disabled={busy}/>}
    {error&&<Notice error>{error}</Notice>}
  </article>
}

export default function TradingLog({account,demo=false,draft,onClearDraft,store=tradingLogStore}){
  const [rows,setRows]=useState([])
  const [mode,setMode]=useState((draft?.practice??demo)?'practice':'actual')
  const [status,setStatus]=useState('all')
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState('')
  const [message,setMessage]=useState('')
  const [limited,setLimited]=useState(false)
  const [attempt,setAttempt]=useState(0)
  useEffect(()=>{
    let active=true
    store.list(account.id).then(result=>{
      if(!active)return
      setRows(result.rows);setLimited(result.limited);setError('');setLoading(false)
    }).catch(err=>{
      if(active){setError(err.message||'Unable to load your trading log.');setLoading(false)}
    })
    return()=>{active=false}
  },[store,account.id,attempt])
  function refresh(){setError('');setMessage('');setLoading(true);setAttempt(n=>n+1)}
  function saved(row){
    setRows(previous=>[row,...previous]);setMode(row.practice?'practice':'actual');setStatus('all');setMessage(row.symbol+' position recorded.')
  }
  function updated(row){setRows(previous=>previous.map(item=>item.id===row.id?row:item));setMessage(row.symbol+' position updated.')}
  function removed(id){setRows(previous=>previous.filter(item=>item.id!==id));setMessage('Position removed.')}
  const selected=rows.filter(row=>row.practice===(mode==='practice'))
  const summary=summarizeTrades(selected)
  const visible=selected.filter(row=>status==='all'||(status==='open'?!row.closed_on:!!row.closed_on))
    .sort((a,b)=>Number(Boolean(a.closed_on))-Number(Boolean(b.closed_on))||(b.closed_on||b.opened_on).localeCompare(a.closed_on||a.opened_on))
  return <section className="mt-6 space-y-5" aria-label="Your trading log">
    {error&&<Notice error>{error} <button type="button" onClick={refresh} className="ml-1 font-semibold underline">Retry</button></Notice>}
    <OpenPosition key={draft?.id||'manual'} account={account} demo={demo} draft={draft} store={store} onSaved={saved} onClearDraft={onClearDraft} disabled={loading||!!error}/>
    {message&&<Notice>{message}</Notice>}
    <div className="space-y-4 rounded-xl border border-neutral-800 bg-[#101112] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Position history</h2>
        <div className="flex gap-1 rounded-lg border border-neutral-700 p-1" role="group" aria-label="Position type">
          {[['actual','Actual'],['practice','Practice']].map(([value,label])=><button key={value} type="button" aria-pressed={mode===value} className={'min-h-10 rounded-md px-3 text-xs font-semibold '+(mode===value?'bg-emerald-400 text-neutral-950':'text-neutral-300 hover:bg-neutral-800')} onClick={()=>setMode(value)}>{label}</button>)}
        </div>
      </div>
      {mode==='practice'&&<p className="text-xs text-amber-300">Practice positions are separate from actual results and never included in customer outcome statistics.</p>}
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[['Open',summary.open],['Closed',summary.closed],['Positive closes',summary.positive],['Average reported return',formatReturn(summary.average)]].map(([label,value])=><div key={label} className="min-w-0 rounded-lg border border-neutral-800 bg-neutral-950 p-3"><dt className="text-xs text-neutral-400">{label}</dt><dd className="mt-1 break-words text-xl font-bold tabular-nums">{loading?'—':value}</dd></div>)}
      </dl>
      <p className="text-xs text-neutral-500">Unweighted mean of reported closed-position returns, not your portfolio return. {limited?'Summary covers the latest 2,000 loaded entries only.':''}</p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1" role="group" aria-label="Position status">{[['all','All'],['open','Open'],['closed','Closed']].map(([value,label])=><button key={value} type="button" aria-pressed={status===value} className={'min-h-10 rounded-lg border px-3 text-xs font-semibold '+(status===value?'border-emerald-400 text-emerald-400':'border-neutral-700 text-neutral-300')} onClick={()=>setStatus(value)}>{label}</button>)}</div>
        <button type="button" className={secondary} onClick={refresh} disabled={loading}>Refresh</button>
      </div>
    </div>
    {loading?<p role="status" className="py-6 text-center text-sm text-neutral-400">Loading your positions…</p>:!error&&(visible.length?<div className="grid gap-3 lg:grid-cols-2">{visible.map(row=><TradeCard key={row.id} row={row} account={account} store={store} onUpdated={updated} onRemoved={removed}/>)}</div>:<div className="rounded-xl border border-neutral-800 bg-[#101112] p-6 text-center"><p className="font-semibold">No {status==='all'?'':status+' '}{mode} positions yet</p><p className="mt-1 text-sm text-neutral-400">Record a position above, or start from a scanner candidate or research report.</p></div>)}
  </section>
}
