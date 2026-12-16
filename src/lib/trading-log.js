const tickerPattern = /^[A-Z][A-Z0-9.-]{0,14}$/
const demoPattern = /^DEMO[0-9]{2}$/

// The browser's local calendar date, not UTC midnight.
export function localDate(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-')
}
export function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '1900-01-01') return false
  const time = Date.parse(value + 'T00:00:00Z')
  return Number.isFinite(time) && new Date(time).toISOString().slice(0,10) === value
}
export function daysBetween(opened, closed) {
  if (!validDate(opened) || !validDate(closed) || closed < opened) return null
  return Math.round((Date.parse(closed) - Date.parse(opened))/86_400_000)
}
export function validateOpening({symbol, openedOn, practice, shareOutcome=false, origin='manual'}, today=localDate()) {
  const clean = String(symbol ?? '').trim().toUpperCase()
  if (!tickerPattern.test(clean)) throw new Error('Enter a single valid stock symbol, such as NVDA.')
  if (!validDate(openedOn) || openedOn > today) throw new Error('Enter an opening date today or earlier.')
  if (typeof practice !== 'boolean') throw new Error('Choose an actual or practice position.')
  if (!practice && demoPattern.test(clean)) throw new Error('Fictional demo symbols can only be recorded as practice.')
  if (!['manual','scanner','research'].includes(origin)) throw new Error('Invalid entry source.')
  return {symbol:clean, opened_on:openedOn, practice, origin, share_outcome:!practice && shareOutcome===true}
}
export function validateClosing({openedOn, closedOn, returnPct}, today=localDate()) {
  if (!validDate(openedOn) || !validDate(closedOn) || closedOn < openedOn || closedOn > today) {
    throw new Error('The closing date must be on or after opening, and no later than today.')
  }
  const raw = String(returnPct ?? '').trim()
  if (!/^[+-]?(?:\d+(?:\.\d{1,4})?|\.\d{1,4})$/.test(raw)) throw new Error('Enter a signed percentage, for example 8, 0 or -5.25.')
  const value = Number(raw)
  if (!Number.isFinite(value) || value < -100 || value > 100000) throw new Error('For a long stock position, enter a return between -100% and 100,000%.')
  return {closed_on:closedOn,return_pct:value}
}
export function summarizeTrades(rows) {
  const closed = rows.filter(row=>row.closed_on != null && row.return_pct != null && Number.isFinite(Number(row.return_pct)))
  const values = closed.map(row=>Number(row.return_pct))
  return {
    open: rows.filter(row=>row.closed_on == null).length,
    closed:closed.length, positive:values.filter(n=>n>0).length,
    negative:values.filter(n=>n<0).length, flat:values.filter(n=>n===0).length,
    average:values.length ? values.reduce((a,b)=>a+b,0)/values.length : null,
  }
}
export function formatReturn(value) {
  if (value == null || !Number.isFinite(Number(value))) return '—'
  const n = Number(value)
  return (n > 0 ? '+' : '') + new Intl.NumberFormat('en-US',{maximumFractionDigits:2}).format(n) + '%'
}
export const isDemoSymbol = symbol => demoPattern.test(String(symbol ?? '').toUpperCase())
export const originName = origin => ({scanner:'Scanner',research:'Research',manual:'Manual'})[origin] || 'Manual'
