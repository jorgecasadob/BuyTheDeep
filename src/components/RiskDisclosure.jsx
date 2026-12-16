import { useState } from 'react'
import { RISK_DISCLOSURE_VERSION, RISK_DISCLOSURE_TITLE, RISK_DISCLOSURE_SECTIONS, RISK_ACKNOWLEDGEMENT } from '../lib/risk-disclosure.js'

export function RiskDisclosureText() {
  return <div className="space-y-4 text-sm leading-relaxed text-neutral-300">
    {RISK_DISCLOSURE_SECTIONS.map(([title,body])=><section key={title}><h3 className="mb-1 font-semibold text-neutral-100">{title}</h3><p>{body}</p></section>)}
    <p className="text-xs text-neutral-400">Version {RISK_DISCLOSURE_VERSION}</p>
  </div>
}

export function RiskDisclosureLink({ acceptedAt }) {
  return <details className="rounded-lg border border-neutral-800 p-3 text-left">
    <summary className="cursor-pointer text-xs font-semibold text-neutral-300 hover:text-white">{RISK_DISCLOSURE_TITLE}</summary>
    <div className="mt-3"><RiskDisclosureText/>{acceptedAt&&<p className="mt-2 text-xs text-neutral-400">Acknowledged {new Date(acceptedAt).toLocaleDateString()}</p>}</div>
  </details>
}

export default function RiskDisclosureGate({ account, onAccept, onDecline, logoutError }) {
  const [checked,setChecked]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const versionMatches=account.riskDisclosure?.version===RISK_DISCLOSURE_VERSION
  async function submit(event) {
    event.preventDefault()
    if(!checked||busy||!versionMatches)return
    setBusy(true);setError('')
    try{await onAccept()}catch(err){setError(err?.message||'Unable to save acknowledgement. Please try again.')}
    finally{setBusy(false)}
  }
  return <>
    <h2 className="text-xl font-bold tracking-tight sm:text-2xl">{RISK_DISCLOSURE_TITLE}</h2>
    <p className="mt-2 text-sm text-neutral-400">Please read and acknowledge this notice before using BuyTheDeep.</p>
    <div role="note" className="my-4 rounded-lg border border-amber-700/60 bg-amber-950/30 p-3 text-sm font-semibold text-amber-200">Your capital is at risk. You may lose your entire investment.</div>
    <RiskDisclosureText/>
    <form onSubmit={submit} className="mt-5 space-y-4 border-t border-neutral-800 pt-5">
      <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-neutral-700 bg-neutral-950 p-3 text-sm leading-relaxed text-neutral-100">
        <input type="checkbox" required checked={checked} disabled={busy||!versionMatches} onChange={event=>setChecked(event.target.checked)} className="mt-0.5 size-5 shrink-0 accent-emerald-400"/>
        <span>{RISK_ACKNOWLEDGEMENT}</span>
      </label>
      <p className="text-xs leading-relaxed text-neutral-400">Your account ID, disclaimer version and acceptance date will be recorded. This acknowledgement is not consent to marketing or other uses of your data.</p>
      {!versionMatches&&<p role="alert" className="text-sm text-amber-300">A different disclosure version is available. Reload the app to review the current notice.</p>}
      {error&&<p role="alert" className="text-sm text-rose-300">{error}</p>}
      <button type="submit" disabled={!checked||busy||!versionMatches} className="min-h-12 w-full rounded-lg bg-emerald-400 px-4 py-3 text-sm font-bold text-neutral-950 hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-50">{busy?'Saving acknowledgement…':'Accept and continue'}</button>
      <button type="button" onClick={onDecline} disabled={busy} className="min-h-11 w-full rounded-lg border border-neutral-700 px-4 py-2.5 text-sm font-medium text-neutral-300 hover:bg-neutral-800 disabled:opacity-50">Decline and sign out</button>
      {logoutError&&<p role="alert" className="text-xs text-rose-300">{logoutError}</p>}
    </form>
  </>
}
