/** Owner-only review queue. Never send a browser-supplied recipient to Brevo. */
import { useState } from 'react'
import { apiFetch } from '../lib/auth-client.js'
import { useLanguage } from '../lib/language-context.js'

const button = 'glass-secondary min-h-11 px-4 text-sm font-semibold text-brand-emerald-soft'

export default function Reviews() {
  const { t } = useLanguage()
  const [rows, setRows] = useState(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function review(action, id) {
    if (busy) return
    setBusy(true)
    setMessage('')
    try {
      const response = await apiFetch('/api/beta/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, id }),
      })
      if (!response.ok) throw new Error()
      const data = await response.json()
      if (action === 'list') setRows(data)
      else if (data.status === 'sent') {
        setRows(rows.filter((row) => row.id !== id))
        setMessage('Approved. Brevo accepted the welcome email.')
      } else {
        setRows(rows.map((row) => (row.id === id ? { ...row, approved: true } : row)))
        setMessage(
          data.status === 'unrecorded'
            ? 'Brevo accepted the email, but its status could not be saved. Check Brevo before retrying.'
            : 'Approved. Check Brevo before retrying in two minutes.',
        )
      }
    } catch {
      setMessage('Refresh to check the application status before trying again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <details
      onToggle={(event) => {
        if (event.currentTarget.open) review('list')
      }}
      className="mb-5 rounded-2xl border border-brand-line bg-brand-panel p-4"
    >
      <summary className="cursor-pointer font-semibold text-brand-emerald-soft">
        {t('Beta applications')}
      </summary>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" className={button} disabled={busy} onClick={() => review('list')}>
          {t('Refresh applications')}
        </button>
        <span role="status" className="text-sm">
          {busy ? t('Please wait…') : t(message)}
        </span>
      </div>
      {rows?.length === 0 && (
        <p className="mt-3 text-sm">{t('No verified applications waiting.')}</p>
      )}
      {rows?.map((row) => (
        <div
          key={row.id}
          className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-brand-line pt-3"
        >
          <div className="min-w-0 break-all">
            <strong>{row.name}</strong>
            <p className="text-sm text-brand-muted">{row.email}</p>
          </div>
          <button
            type="button"
            disabled={busy}
            className={button}
            onClick={() => review(row.approved ? 'retry' : 'approve', row.id)}
          >
            {row.approved ? t('Retry welcome email') : t('Approve & welcome')}
          </button>
        </div>
      ))}
    </details>
  )
}
