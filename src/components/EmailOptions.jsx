import { useState } from 'react'
import { useLanguage } from '../lib/language-context.js'
import { SUPPORT_EMAIL } from '../lib/support.js'

const style =
  'glass-secondary inline-flex min-h-11 w-full items-center justify-center px-3 py-2 text-center text-sm font-semibold text-brand-emerald-soft'

// Reuse the reviewed mailto draft for every route. Never send or store a message here.
export default function EmailOptions({ href }) {
  const { t } = useLanguage()
  const [status, setStatus] = useState('')
  const params = new URL(href).searchParams
  const subject = params.get('subject')
  const body = params.get('body') || subject

  // Build the external URL only on explicit request, avoiding link prefetch of private details.
  function openGmail() {
    const query = new URLSearchParams({ view: 'cm', fs: '1', to: SUPPORT_EMAIL, su: subject, body })
    window.open('https://mail.google.com/mail/?' + query, '_blank', 'noopener,noreferrer')
  }

  async function copyMessage() {
    try {
      await navigator.clipboard.writeText(body)
      setStatus('copied')
    } catch {
      setStatus('manual')
    }
  }

  return (
    <div role="group" aria-label={subject} className="flex min-w-0 flex-col gap-2">
      <button type="button" className={style} onClick={openGmail}>
        {t('Open Gmail')}
      </button>
      <a className={style} href={href}>
        {t('Open default email app')}
      </a>
      <button type="button" className={style} onClick={copyMessage}>
        {t('Copy message')}
      </button>
      <div role="status" className="text-sm text-brand-muted empty:hidden">
        {status === 'copied' && t('Message copied')}
        {status === 'manual' && (
          <label className="block">
            {t('Select and copy the message below.')}
            <textarea
              readOnly
              rows={5}
              value={body}
              onFocus={(event) => event.target.select()}
              className="mt-2 block w-full rounded-xl border border-brand-line bg-brand-panel p-3 text-base"
            />
          </label>
        )}
      </div>
    </div>
  )
}
