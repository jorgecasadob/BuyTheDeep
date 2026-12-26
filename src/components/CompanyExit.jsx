import { useState } from 'react'
import { getAuthClient } from '../lib/auth-client.js'

// Quantities are decimal strings in the database. Keep fractional shares exact.
function units(s) {
  if (!/^\d{1,16}([.]\d{1,8})?$/.test(s)) return 0n
  const [whole, fraction = ''] = s.split('.')
  return BigInt(whole + fraction.padEnd(8, '0'))
}
function shares(n) {
  return n / 100000000n + '.' + String(n % 100000000n).padStart(8, '0')
}
export default function CompanyExit({ row, es, busy, setBusy, refresh }) {
  const copyFor = (en, sp) => (es ? sp : en)
  const [today] = useState(() =>
    new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Madrid' }).format(new Date()),
  )
  const [mode, setMode] = useState('')
  const [total, setTotal] = useState(row.initial || '')
  const [opened, setOpened] = useState(row.opened || '')
  const [day, setDay] = useState(today)
  const [price, setPrice] = useState('')
  const [qty, setQty] = useState('')
  const [share, setShare] = useState(false)
  const [failed, fail] = useState(false)
  const [review, confirm] = useState(false)
  const final = mode === 'final'
  const fills = row.fills
  const left = units(total) - fills.reduce((v, f) => v + units(f.qty), 0n)
  const remaining = left > 0n ? shares(left).replace(/0+$/, '').replace(/[.]$/, '') : ''
  const sale = final ? remaining : qty
  const valid =
    units(sale) > 0n &&
    (final || units(sale) < left) &&
    units(price) > 0n &&
    price * 1 < 1e10 &&
    day &&
    day <= today &&
    opened &&
    opened <= day &&
    (!row.before || opened < row.before) &&
    (!fills.length || day >= fills.at(-1).date)
  // Preview the whole swing including prior fills. The database recomputes the final return.
  const proceeds = fills.reduce(
    (v, f) => v + Number(f.qty) * Number(f.price),
    Number(sale) * Number(price),
  )
  const estimate = (proceeds / (Number(total) * row.plan.average) - 1) * 100
  const partialLabel = copyFor('Partial exit', 'Salida parcial')
  const finalLabel = copyFor('Close position', 'Cerrar posición')
  const input =
    'mt-1 block w-full min-w-0 rounded-xl bg-brand-base border border-brand-line p-2 text-base'
  function decimal(label, value, update) {
    return (
      <label className="block">
        {label}
        <input
          className={input}
          inputMode="decimal"
          required
          value={value}
          onChange={(e) => update(e.target.value.replace(',', '.'))}
        />
      </label>
    )
  }
  // The server compares the fill count under lock to reject stale submissions from another tab.
  async function save() {
    if (!valid || busy || failed) return
    setBusy(true)
    try {
      const client = await getAuthClient()
      const { error } = await client.rpc('caroni_record_exit', {
        position_id: row.id,
        prior_count: fills.length,
        entry_day: opened,
        total_qty: total,
        sale_day: day,
        sale_qty: sale,
        sale_price: price,
        is_final: final,
        share_result: final && share,
      })
      if (error) throw error
      refresh()
    } catch {
      fail(true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="grid min-w-0 gap-2 text-sm">
      {fills.length > 0 && (
        <details>
          <summary className="cursor-pointer text-brand-emerald-soft">
            {remaining} {copyFor('remaining', 'restantes')} · {copyFor('Sales', 'Ventas')} (
            {fills.length})
          </summary>
          {fills.map((f, i) => (
            <p key={i} className="mt-2 tabular-nums">
              {f.date} · {Number(f.qty)} × ${Number(f.price)}
            </p>
          ))}
        </details>
      )}
      {!mode ? (
        <div className="grid gap-2">
          <button disabled={busy} className="glass-secondary" onClick={() => setMode('partial')}>
            {partialLabel}
          </button>
          <button disabled={busy} className="glass-primary" onClick={() => setMode('final')}>
            {finalLabel}
          </button>
        </div>
      ) : (
        <fieldset disabled={busy} className="min-w-0 space-y-3">
          <legend className="font-semibold">
            {row.symbol} · {final ? finalLabel : partialLabel}
          </legend>
          <p className="text-xs text-brand-muted">
            {copyFor(
              'Record a completed sale only. This sends no order to your broker.',
              'Registra solo ventas ejecutadas. No se envían órdenes al bróker.',
            )}
          </p>
          {failed ? (
            <>
              <p role="alert">
                {copyFor(
                  'Could not confirm the sale. Refresh and check your records before retrying.',
                  'No se pudo confirmar la venta. Actualiza y revisa los datos antes de reintentar.',
                )}
              </p>
              <button className="glass-secondary" onClick={refresh}>
                {copyFor('Refresh holdings', 'Actualizar cartera')}
              </button>
            </>
          ) : review ? (
            <>
              <p>
                {opened} → {day}
              </p>
              <p>
                {sale} × ${price} USD
              </p>
              <p>
                {final
                  ? copyFor(
                      'This moves the position into history.',
                      'La posición pasará al historial.',
                    )
                  : copyFor('Remaining shares', 'Acciones restantes') +
                    ' · ' +
                    Number(shares(left - units(qty)))}
              </p>
              {final && (
                <p className="text-brand-emerald-soft">
                  {copyFor('Estimated gross return in USD', 'Rentabilidad bruta estimada en USD')} ·{' '}
                  {estimate.toFixed(2)}%
                </p>
              )}
              {final && row.published && (
                <label className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={share}
                    onChange={(e) => setShare(e.target.checked)}
                  />
                  {copyFor(
                    'Share symbol, dates and return with beta members',
                    'Compartir símbolo, fechas y rentabilidad con la beta',
                  )}
                </label>
              )}
              <div className="grid gap-2">
                <button className="glass-secondary" onClick={() => confirm(false)}>
                  {copyFor('Back', 'Volver')}
                </button>
                <button className="glass-primary" onClick={save}>
                  {final
                    ? copyFor('Confirm close', 'Confirmar cierre')
                    : copyFor('Save partial exit', 'Guardar salida parcial')}
                </button>
              </div>
            </>
          ) : (
            <>
              {!row.opened && (
                <label className="block">
                  {copyFor('Actual opening date', 'Fecha real de apertura')}
                  <input
                    className={input}
                    type="date"
                    value={opened}
                    onChange={(e) => setOpened(e.target.value)}
                  />
                </label>
              )}
              {!row.initial &&
                decimal(
                  copyFor(
                    'Total swing shares before any sales',
                    'Total de acciones del swing antes de vender',
                  ),
                  total,
                  setTotal,
                )}
              <label className="block">
                {copyFor('Sale date', 'Fecha de venta')}
                <input
                  className={input}
                  type="date"
                  min={fills.at(-1)?.date || opened}
                  max={today}
                  value={day}
                  onChange={(e) => setDay(e.target.value)}
                />
              </label>
              {final ? (
                <p>
                  {copyFor('Sell quantity · all remaining', 'Cantidad vendida · todo el saldo')} ·{' '}
                  {remaining || '—'}
                </p>
              ) : (
                decimal(copyFor('Shares sold', 'Acciones vendidas'), qty, setQty)
              )}
              {decimal(
                copyFor('Execution price per share (USD)', 'Precio de ejecución por acción (USD)'),
                price,
                setPrice,
              )}
              {qty && !final && units(qty) >= left && (
                <p role="alert">
                  {copyFor(
                    'A partial exit must leave shares open.',
                    'Una salida parcial debe dejar acciones abiertas.',
                  )}
                </p>
              )}
              {opened && row.before && opened >= row.before && (
                <p role="alert">
                  {copyFor('Entry must be before ', 'La apertura debe ser anterior a ')}
                  {row.before}
                </p>
              )}
              <div className="grid gap-2">
                <button
                  className="glass-secondary"
                  onClick={() => {
                    setMode('')
                    setShare(false)
                    setQty('')
                    setPrice('')
                  }}
                >
                  {copyFor('Cancel', 'Cancelar')}
                </button>
                <button disabled={!valid} className="glass-primary" onClick={() => confirm(true)}>
                  {copyFor('Review sale', 'Revisar venta')}
                </button>
              </div>
            </>
          )}
        </fieldset>
      )}
    </div>
  )
}
