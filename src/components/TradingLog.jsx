/**
 * Trading journal
 *
 * Manages the signed-in user’s open and closed positions, manual outcomes and optional sharing
 * preferences. Actual and practice records remain separate.
 */

import { useLanguage } from '../lib/language-context.js'
import { useEffect, useState } from 'react'
import {
  daysBetween,
  formatReturn,
  isDemoSymbol,
  localDate,
  originName,
  summarizeTrades,
  validateClosing,
  validateOpening,
} from '../lib/trading-log.js'
import { parseTarget, targetSummary } from '../lib/scenarios.js'
import { downloadTradingCsv } from '../lib/trading-csv.js'
import TradingPerformance from './TradingPerformance.jsx'
import { tradingLogStore } from '../lib/trading-log-store.js'

const field =
  'mt-1.5 block min-w-0 w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2.5 text-base text-neutral-100 outline-none focus:border-brand-emerald-soft disabled:opacity-50'
const action =
  'min-h-11 glass-primary px-4 py-2.5 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50'
const secondary =
  'glass-secondary min-h-11 px-3 py-2 text-sm font-semibold text-neutral-200 disabled:opacity-50'
const displayDate = (value, locale) =>
  value
    ? new Date(value + 'T00:00:00').toLocaleDateString(locale, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '—'
const returnColor = (n) =>
  Number(n) > 0 ? 'text-brand-emerald-soft' : Number(n) < 0 ? 'text-rose-400' : 'text-neutral-200'

function Notice({ children, error = false }) {
  return (
    <p
      role={error ? 'alert' : 'status'}
      className={
        'rounded-lg border p-3 text-xs leading-relaxed ' +
        (error
          ? 'border-rose-900/70 bg-rose-950/30 text-rose-200'
          : 'border-emerald-900/60 bg-emerald-950/25 text-emerald-200')
      }
    >
      {children}
    </p>
  )
}
// Optional sharing consent applies to actual positions only.
function ShareChoice({ checked, onChange, disabled = false }) {
  const { t } = useLanguage()
  return (
    <label className="flex items-start gap-2 text-xs leading-5 text-neutral-400">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-1 size-4 shrink-0 accent-brand-emerald"
      />
      <span>
        {t(
          "Include this actual position's reported outcome in the project's combined statistics (optional).",
        )}
      </span>
    </label>
  )
}
// Opening entry form: validate the ticker and date, save the record and reset the draft.
function TargetField({ value, onChange, disabled }) {
  const { language } = useLanguage()
  return (
    <label className="block min-w-0 text-xs font-medium text-neutral-300">
      {language === 'es' ? 'Objetivo opcional (%)' : 'Optional target (%)'}
      <input
        className={field}
        inputMode="decimal"
        placeholder="10"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  )
}

function TargetEditor({ row, account, store, onUpdated }) {
  const { language, locale } = useLanguage()
  const es = language === 'es'
  const [value, setValue] = useState(String(row.target_pct ?? ''))
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save(e) {
    e.preventDefault()
    setBusy(true)
    try {
      const result = await store.update(
        account.id,
        row.id,
        { target_pct: parseTarget(value) },
        { onlyOpen: true },
      )
      if (!result?.id) throw new Error()
      onUpdated(result)
      setEditing(false)
    } catch (err) {
      setError(
        err instanceof RangeError
          ? invalidTarget(es)
          : es
            ? 'No se pudo guardar. Actualiza el registro.'
            : 'Could not save. Refresh the log.',
      )
    } finally {
      setBusy(false)
    }
  }
  return editing ? (
    <form className="space-y-2" onSubmit={save}>
      <TargetField value={value} onChange={setValue} disabled={busy} />
      {error && <p role="alert">{error}</p>}
      <button disabled={busy} className={secondary}>
        {es ? 'Guardar objetivo' : 'Save target'}
      </button>
      <button disabled={busy} className={secondary} type="button" onClick={() => setEditing(false)}>
        {es ? 'Cancelar' : 'Cancel'}
      </button>
    </form>
  ) : (
    <div className="flex flex-wrap gap-2 items-center justify-between text-sm">
      <span>
        {es ? 'ROI objetivo' : 'Target ROI'}{' '}
        <strong className="text-brand-emerald-soft">{formatReturn(row.target_pct, locale)}</strong>
      </span>
      <button
        className={secondary}
        onClick={() => {
          setValue(String(row.target_pct ?? ''))
          setError('')
          setEditing(true)
        }}
      >
        {es ? 'Editar objetivo' : 'Edit target'}
      </button>
    </div>
  )
}

const invalidTarget = (es) =>
  es
    ? 'Introduce un porcentaje positivo de hasta 100 000 con un máximo de cuatro decimales.'
    : 'Enter a positive percentage up to 100,000 with up to four decimal places.'

function Targets({ rows, limited }) {
  const { language, locale } = useLanguage()
  const es = language === 'es'
  const { count, open, mean } = targetSummary(rows)
  if (!open) return null
  return (
    <aside className="rounded-2xl border border-brand-line bg-brand-panel p-5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">
          {es ? 'ROI si se alcanzan los objetivos' : 'ROI if targets are reached'}
        </h2>
        <strong className="text-2xl text-brand-emerald-soft">{formatReturn(mean, locale)}</strong>
      </div>
      <p className="text-sm">
        {count} / {open} {es ? 'posiciones abiertas con objetivo' : 'open positions with targets'}
      </p>
      <p className="text-xs text-brand-muted">
        {limited && (es ? 'Solo registros cargados. ' : 'Loaded records only. ')}
        {es
          ? 'Media con el mismo peso por posición. Excluye posiciones sin objetivo. No es una previsión.'
          : 'Assumes equal investments. Excludes positions without targets. This is a scenario, not a forecast.'}
      </p>
    </aside>
  )
}

function OpenPosition({ demo, draft, account, store, onSaved, onClearDraft, disabled }) {
  const { t, errorText, language } = useLanguage()
  const [target, setTarget] = useState('')
  const [symbol, setSymbol] = useState(draft?.symbol || '')
  const [openedOn, setOpenedOn] = useState(localDate)
  const [practice, setPractice] = useState(draft?.practice ?? demo)
  const [share, setShare] = useState(false)
  const [origin, setOrigin] = useState(draft?.origin || 'manual')
  const [locked, setLocked] = useState(Boolean(draft))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const fictional = isDemoSymbol(symbol)
  const actualPractice = practice || fictional
  function reset() {
    setTarget('')
    setSymbol('')
    setOpenedOn(localDate())
    setPractice(demo)
    setShare(false)
    setOrigin('manual')
    setLocked(false)
    onClearDraft?.()
  }
  async function submit(event) {
    event.preventDefault()
    if (busy || disabled) return
    setBusy(true)
    setError('')
    try {
      const data = validateOpening({
        symbol,
        openedOn,
        practice: actualPractice,
        shareOutcome: share,
        origin,
      })
      const pct = parseTarget(target)
      if (pct != null) data.target_pct = pct
      const saved = await store.open(account.id, data)
      if (!saved?.id) throw new Error('Unable to verify that the position was saved.')
      onSaved(saved)
      reset()
    } catch (err) {
      setError(err.message || 'Unable to save the position.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <form
      onSubmit={submit}
      className="space-y-4 rounded-xl border border-brand-line bg-brand-panel p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">{t('Record an open position')}</h2>
          <p className="mt-1 text-xs text-neutral-400">
            {t('Record a decision you already made. No amount or broker connection required.')}
          </p>
        </div>
        {locked && (
          <button type="button" className={secondary} onClick={reset} disabled={busy}>
            {t('Clear selection')}
          </button>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="min-w-0 text-xs font-medium text-neutral-300" htmlFor="log-symbol">
          {t('Stock symbol') + ' '}
          <input
            id="log-symbol"
            value={symbol}
            onChange={(e) => {
              setSymbol(e.target.value.toUpperCase())
              if (isDemoSymbol(e.target.value)) {
                setPractice(true)
                setShare(false)
              }
            }}
            readOnly={locked}
            required
            maxLength={15}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            placeholder={demo ? t('DEMO01 or NVDA') : 'NVDA'}
            disabled={busy || disabled}
            className={field}
          />
        </label>
        <label className="min-w-0 text-xs font-medium text-neutral-300" htmlFor="log-opened">
          {t('Opening date') + ' '}
          <input
            id="log-opened"
            type="date"
            min="1900-01-01"
            max={localDate()}
            value={openedOn}
            onChange={(e) => setOpenedOn(e.target.value)}
            required
            disabled={busy || disabled}
            className={field}
          />
        </label>
        <TargetField value={target} onChange={setTarget} disabled={busy || disabled} />
        <label className="min-w-0 text-xs font-medium text-neutral-300" htmlFor="log-type">
          {t('Position type') + ' '}
          <select
            id="log-type"
            value={actualPractice ? 'practice' : 'actual'}
            onChange={(e) => {
              setPractice(e.target.value === 'practice')
              setShare(false)
            }}
            disabled={busy || disabled || fictional || (locked && draft?.practice === true)}
            className={field}
          >
            <option value="actual">{t('Actual position')}</option>
            <option value="practice">{t('Practice position')}</option>
          </select>
        </label>
      </div>
      {locked && (
        <p className="text-xs text-neutral-400">
          {t('Source:') + ' '}
          {t(originName(origin))}
          {actualPractice ? t(' · Fictional example; practice only.') : ''}
        </p>
      )}
      {fictional && !locked && (
        <p className="text-xs text-amber-300">
          {t('Fictional symbols can only be logged as practice.')}
        </p>
      )}
      {!actualPractice && (
        <ShareChoice checked={share} onChange={setShare} disabled={busy || disabled} />
      )}
      <details className="rounded-lg border border-brand-line px-3 py-2 text-xs leading-relaxed text-neutral-400">
        <summary className="min-h-8 cursor-pointer font-semibold text-neutral-300">
          {t('How your log data is used')}
        </summary>
        <p className="mt-2">
          {t(
            'We store only the symbol, dates, source, position type, optional statistics preference and the return you report when closing. Other app users cannot read your entries. The database administrator maintains the service.',
          )}
        </p>
        <p className="mt-2">
          {t(
            'You can choose to include closed actual positions in combined outcome statistics and change that choice or remove the record later. Practice positions are excluded. Results are self-reported, not broker-verified.',
          )}
        </p>
      </details>
      {error && (
        <Notice error>
          {error === 'Invalid target' ? invalidTarget(language === 'es') : errorText(error)}
        </Notice>
      )}
      <button
        className={action + ' w-full sm:w-auto'}
        disabled={busy || disabled || !symbol.trim()}
        type="submit"
      >
        {busy ? t('Saving…') : t('Record position')}
      </button>
    </form>
  )
}

// Position card: close or edit reported results, update sharing and confirm deletion.
function TradeCard({ row, account, store, onUpdated, onRemoved }) {
  const { t, locale, errorText } = useLanguage()
  const closed = row.closed_on != null
  const [edit, setEdit] = useState(false)
  const [openedOn, setOpenedOn] = useState(row.opened_on)
  const [closedOn, setClosedOn] = useState(row.closed_on || localDate())
  const [reported, setReported] = useState(row.return_pct == null ? '' : String(row.return_pct))
  const [busy, setBusy] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [error, setError] = useState('')
  const days = daysBetween(row.opened_on, row.closed_on || localDate())
  function startEdit() {
    setOpenedOn(row.opened_on)
    setClosedOn(row.closed_on || localDate())
    setReported(row.return_pct == null ? '' : String(row.return_pct))
    setError('')
    setConfirmRemove(false)
    setEdit(true)
  }
  // Closing and editing use the same validated calendar dates and reported percentage.
  async function save(event) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const { opened_on } = validateOpening({
        symbol: row.symbol,
        openedOn,
        practice: row.practice,
        origin: row.origin,
      })
      const fields = {
        opened_on,
        ...validateClosing({ openedOn, closedOn, returnPct: reported }, localDate(), locale),
      }
      const updated = await store.update(account.id, row.id, fields, { onlyOpen: !closed })
      if (!updated?.id) throw new Error('Unable to verify the updated position.')
      onUpdated(updated)
      setEdit(false)
    } catch (err) {
      setError(err.message || 'Unable to save the closing result.')
    } finally {
      setBusy(false)
    }
  }
  async function changeShare(value) {
    setBusy(true)
    setError('')
    try {
      const updated = await store.update(account.id, row.id, { share_outcome: value })
      if (!updated?.id) throw new Error('Unable to verify your preference.')
      onUpdated(updated)
    } catch (err) {
      setError(err.message || 'Unable to save your preference.')
    } finally {
      setBusy(false)
    }
  }
  async function remove() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const deleted = await store.remove(account.id, row.id)
      if (deleted?.id !== row.id) throw new Error('Unable to verify that the entry was removed.')
      onRemoved(row.id)
    } catch (err) {
      setError(err.message || 'Unable to remove the entry.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <article
      className="space-y-4 rounded-xl border border-brand-line bg-brand-panel p-4 sm:p-5"
      aria-label={t(closed ? '{symbol} closed position' : '{symbol} open position', {
        symbol: row.symbol,
      })}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="break-all text-xl font-bold">{row.symbol}</h3>
          <p className="mt-1 text-xs text-neutral-400">
            {t(originName(row.origin))} · {row.practice ? t('Practice') : t('Actual position')}
          </p>
        </div>
        <div className="shrink-0 text-right">
          {closed ? (
            <>
              <p className={'text-2xl font-bold tabular-nums ' + returnColor(row.return_pct)}>
                {formatReturn(row.return_pct, locale)}
              </p>
              <p className="mt-0.5 text-xs text-neutral-400">{t('Reported return')}</p>
            </>
          ) : (
            <span className="rounded-md bg-brand-gold-wash px-2.5 py-1 text-xs font-semibold text-brand-gold-soft">
              {t('Open position')}
            </span>
          )}
        </div>
      </div>
      {!closed && !edit && <TargetEditor {...{ row, account, store, onUpdated }} />}
      <dl className="grid grid-cols-3 gap-2 rounded-lg bg-neutral-950/75 p-3 text-xs">
        <div className="min-w-0">
          <dt className="text-brand-muted">{t('Opened')}</dt>
          <dd className="mt-1 font-semibold">{displayDate(row.opened_on, locale)}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-brand-muted">{t('Closed')}</dt>
          <dd className="mt-1 font-semibold">{displayDate(row.closed_on, locale)}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-brand-muted">{t('Holding time')}</dt>
          <dd className="mt-1 font-semibold">
            {days == null ? '—' : t(days === 1 ? '{count} day' : '{count} days', { count: days })}
          </dd>
        </div>
      </dl>
      {edit ? (
        <form onSubmit={save} className="space-y-3 rounded-lg border border-neutral-700 p-3">
          <h4 className="text-sm font-bold">
            {closed ? t('Correct closing result') : t('Record closure')}
          </h4>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="min-w-0 text-xs text-neutral-300" htmlFor={'open-' + row.id}>
              {t('Opening date')}
              <input
                id={'open-' + row.id}
                type="date"
                className={field}
                min="1900-01-01"
                max={localDate()}
                value={openedOn}
                onChange={(e) => setOpenedOn(e.target.value)}
                required
                disabled={busy}
              />
            </label>
            <label className="min-w-0 text-xs text-neutral-300" htmlFor={'close-' + row.id}>
              {t('Closing date')}
              <input
                id={'close-' + row.id}
                type="date"
                className={field}
                min={openedOn}
                max={localDate()}
                value={closedOn}
                onChange={(e) => setClosedOn(e.target.value)}
                required
                disabled={busy}
              />
            </label>
          </div>
          <label className="block text-xs text-neutral-300" htmlFor={'return-' + row.id}>
            {t('Total reported return (%)')}
            <input
              id={'return-' + row.id}
              type="text"
              className={field}
              value={reported}
              onChange={(e) => setReported(e.target.value)}
              placeholder={t('8 or -5.25')}
              maxLength={14}
              required
              disabled={busy}
              autoComplete="off"
            />
          </label>
          <p className="text-xs text-neutral-400">
            {t(
              'Enter a positive, negative or zero percentage without thousands separators. If you sold in parts, enter the combined realised return for the whole position.',
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={action} disabled={busy}>
              {busy ? t('Saving…') : t('Save closing result')}
            </button>
            <button
              type="button"
              className={secondary}
              disabled={busy}
              onClick={() => {
                setEdit(false)
                setError('')
              }}
            >
              {t('Cancel')}
            </button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={startEdit}
            className={closed ? secondary : action}
          >
            {closed ? t('Edit result') : t('Close position')}
          </button>
          {confirmRemove ? (
            <div
              className="flex flex-1 flex-wrap items-center gap-2"
              role="group"
              aria-label={t('Confirm removing position')}
            >
              <span className="text-xs text-rose-300">{t('Remove this record?')}</span>
              <button
                type="button"
                disabled={busy}
                onClick={remove}
                className={secondary + ' text-rose-300'}
              >
                {t('Remove')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmRemove(false)}
                className={secondary}
              >
                {t('Cancel')}
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setConfirmRemove(true)
                setError('')
              }}
              className={secondary}
            >
              {t('Remove')}
            </button>
          )}
        </div>
      )}
      {!row.practice && (
        <ShareChoice checked={row.share_outcome === true} onChange={changeShare} disabled={busy} />
      )}
      {error && <Notice error>{errorText(error)}</Notice>}
    </article>
  )
}

// Journal coordination: load owned records, apply filters and coordinate local updates.
export default function TradingLog({
  account,
  demo = false,
  draft,
  onClearDraft,
  store = tradingLogStore,
}) {
  const { t, errorText, language } = useLanguage()
  const [loadedFor, setLoadedFor] = useState(null)
  const [rows, setRows] = useState([])
  const [mode, setMode] = useState((draft?.practice ?? demo) ? 'practice' : 'actual')
  const [status, setStatus] = useState('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [limited, setLimited] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    store
      .list(account.id)
      .then((result) => {
        if (!active) return
        setLoadedFor(account.id)
        setRows(result.rows)
        setLimited(result.limited)
        setError('')
        setLoading(false)
      })
      .catch((err) => {
        if (active) {
          setError(err.message || 'Unable to load your trading log.')
          setLoading(false)
        }
      })
    return () => {
      active = false
    }
  }, [store, account.id, attempt])
  // Refresh or update the in-memory list after a successful database operation.
  function refresh() {
    setError('')
    setMessage('')
    setLoading(true)
    setAttempt((n) => n + 1)
  }
  function saved(row) {
    setRows((previous) => [row, ...previous])
    setMode(row.practice ? 'practice' : 'actual')
    setStatus('all')
    setMessage({ key: '{symbol} position recorded.', values: { symbol: row.symbol } })
  }
  function updated(row) {
    setRows((previous) => previous.map((item) => (item.id === row.id ? row : item)))
    setMessage({ key: '{symbol} position updated.', values: { symbol: row.symbol } })
  }
  function removed(id) {
    setRows((previous) => previous.filter((item) => item.id !== id))
    setMessage({ key: 'Position removed.' })
  }
  const selected = rows.filter((row) => row.practice === (mode === 'practice'))
  const summary = summarizeTrades(selected)
  const visible = selected
    .filter((row) => status === 'all' || (status === 'open' ? !row.closed_on : !!row.closed_on))
    .sort(
      (a, b) =>
        Number(Boolean(a.closed_on)) - Number(Boolean(b.closed_on)) ||
        (b.closed_on || b.opened_on).localeCompare(a.closed_on || a.opened_on),
    )
  const performancePanel = (
    <TradingPerformance
      key={'performance-' + mode}
      rows={rows}
      mode={mode}
      onModeChange={setMode}
      loading={loading}
      error={error}
      limited={limited}
    />
  )
  return (
    <section className="mt-6 space-y-5" aria-label={t('Your trading log')}>
      {error && (
        <Notice error>
          {errorText(error)}{' '}
          <button type="button" onClick={refresh} className="ml-1 font-semibold underline">
            {t('Retry')}
          </button>
        </Notice>
      )}
      {!draft && performancePanel}
      {!loading && !error && <Targets rows={selected} limited={limited} />}
      <OpenPosition
        key={draft?.id || 'manual'}
        account={account}
        demo={demo}
        draft={draft}
        store={store}
        onSaved={saved}
        onClearDraft={onClearDraft}
        disabled={loading || !!error}
      />
      {message && <Notice>{t(message.key, message.values)}</Notice>}
      {draft && performancePanel}
      <div className="space-y-3 rounded-xl border border-brand-line bg-brand-panel p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">{t('Position history')}</h2>
            <p className="mt-1 text-xs text-brand-muted">
              {mode === 'practice' ? t('Practice') : t('Actual')}
              {' ' + t('· All dates')}
              {loading || error
                ? ''
                : ' · ' +
                  t('{open} currently open · {closed} closed', {
                    open: summary.open,
                    closed: summary.closed,
                  })}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={secondary}
              disabled={loading || !!error || loadedFor !== account.id || !visible.length}
              onClick={() => downloadTradingCsv(visible, language, mode, status)}
            >
              {limited
                ? language === 'es'
                  ? 'Descargar CSV parcial'
                  : 'Download partial CSV'
                : language === 'es'
                  ? 'Descargar CSV'
                  : 'Download CSV'}
              {!loading && !error && loadedFor === account.id && ` (${visible.length})`}
            </button>
            <button type="button" className={secondary} onClick={refresh} disabled={loading}>
              {t('Refresh')}
            </button>
          </div>
        </div>
        <div className="flex gap-1" role="group" aria-label={t('Position status')}>
          {[
            ['all', t('All')],
            ['open', t('Open')],
            ['closed', t('Closed')],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={status === value}
              className="glass-segment min-h-11 px-3 text-xs font-semibold text-neutral-300"
              onClick={() => setStatus(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {loading ? (
        <p role="status" className="py-6 text-center text-sm text-neutral-400">
          {t('Loading your positions…')}
        </p>
      ) : (
        !error &&
        (visible.length ? (
          <div className="grid gap-3 lg:grid-cols-2">
            {visible.map((row) => (
              <TradeCard
                key={row.id}
                row={row}
                account={account}
                store={store}
                onUpdated={updated}
                onRemoved={removed}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-brand-line bg-brand-panel p-6 text-center">
            <p className="font-semibold">
              {t(
                {
                  actual: {
                    all: 'No actual positions yet',
                    open: 'No open actual positions yet',
                    closed: 'No closed actual positions yet',
                  },
                  practice: {
                    all: 'No practice positions yet',
                    open: 'No open practice positions yet',
                    closed: 'No closed practice positions yet',
                  },
                }[mode][status],
              )}
            </p>
            <p className="mt-1 text-sm text-neutral-400">
              {t('Record a position above, or start from a scanner candidate or research report.')}
            </p>
          </div>
        ))
      )}
    </section>
  )
}
