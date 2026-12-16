import { useState } from 'react'
import { getAuthClient } from '../lib/auth-client.js'
import { countryName, isCountryCode } from '../lib/countries.js'
import CountrySelect from './CountrySelect.jsx'

export default function CountryEditor({ account, onCountrySaved }) {
  const [editing,setEditing]=useState(false)
  const [value,setValue]=useState(account.countryCode||'')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [saved,setSaved]=useState(false)
  async function submit(event) {
    event.preventDefault()
    if(busy||!isCountryCode(value))return
    setBusy(true);setError('');setSaved(false)
    try{
      const client=await getAuthClient()
      const {data,error:err}=await client.from('profiles').update({country_code:value}).eq('id',account.id).select('country_code').single()
      if(err||data?.country_code!==value)throw new Error('Unable to save country.')
      onCountrySaved?.(value);setEditing(false);setSaved(true)
    }catch{setError('Unable to save your country. Please try again.')}
    finally{setBusy(false)}
  }
  return <div className="border-t border-neutral-800 pt-3">
    {editing?<form onSubmit={submit} className="space-y-2"><CountrySelect id="account-country" value={value} onChange={setValue} disabled={busy}/><div className="flex items-center gap-2"><button type="submit" disabled={busy||!value} className="flex-1 rounded-md bg-emerald-400 px-2 py-2 text-xs font-bold text-neutral-950 disabled:opacity-50">{busy?'Saving…':'Save'}</button><button type="button" disabled={busy} onClick={()=>setEditing(false)} className="rounded-md border border-neutral-700 px-2 py-2 text-xs">Cancel</button></div>{error&&<p role="alert" className="text-xs text-rose-300">{error}</p>}</form>:
      <div className="flex items-start justify-between gap-2"><div><p className="text-xs text-neutral-500">Country of residence</p><p className="mt-1 text-xs font-semibold">{countryName(account.countryCode)}</p>{saved&&<p role="status" className="mt-1 text-xs text-emerald-400">Saved</p>}</div><button type="button" onClick={()=>{setValue(account.countryCode||'');setEditing(true);setError('');setSaved(false)}} className="text-xs text-emerald-400 hover:underline">{account.countryCode?'Edit':'Add'}</button></div>}
  </div>
}
