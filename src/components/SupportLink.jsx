/**
 * Pre-login support link
 *
 * Exposes the public support inbox on authentication screens, including when a user cannot sign
 * in.
 */

import EmailOptions from './EmailOptions.jsx'
import { useLanguage } from '../lib/language-context.js'
import {
  INSTAGRAM_HANDLE,
  INSTAGRAM_URL,
  SUPPORT_EMAIL,
  supportMailto,
  X_HANDLE,
  X_URL,
} from '../lib/support.js'

// A plain external link loads no Instagram scripts or tracking pixels in the app.
export function InstagramLink() {
  return (
    <a
      href={INSTAGRAM_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-11 max-w-full items-center gap-2 text-sm font-semibold text-brand-emerald-soft underline underline-offset-4"
    >
      <svg
        aria-hidden="true"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
      </svg>
      <span className="sr-only">Instagram </span>
      {INSTAGRAM_HANDLE}
      <span aria-hidden="true">↗</span>
    </a>
  )
}

export function XLink() {
  return (
    <a
      href={X_URL}
      target="_blank"
      rel="noreferrer"
      aria-label="Caroni Trading on X"
      className="inline-flex min-h-11 max-w-full items-center gap-2 text-sm font-semibold text-brand-emerald-soft underline underline-offset-4"
    >
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
        <path d="M18.9 2H22l-7.6 8.7L23.3 22h-7l-5.5-7.2L4.5 22H1.4l8-9.2L.9 2h7.2l5 6.6L18.9 2Zm-1.1 18h1.7L7 3.9H5.2L17.8 20Z" />
      </svg>
      {X_HANDLE}
      <span aria-hidden="true">↗</span>
    </a>
  )
}

export default function SupportLink() {
  const { t } = useLanguage()
  return (
    <div className="flex flex-col items-center">
      <details className="w-full max-w-sm text-center">
        <summary className="cursor-pointer py-3 text-xs font-semibold text-brand-emerald-soft underline underline-offset-4">
          {t('Need help? Contact support')}
          <span className="mt-1.5 block break-all font-normal">{SUPPORT_EMAIL}</span>
        </summary>
        <EmailOptions
          key={t('Account help')}
          href={supportMailto(t('Account help'), t('Tell us how we can help:'))}
        />
      </details>
      <div className="flex flex-wrap items-center justify-center gap-x-6">
        <InstagramLink />
        <XLink />
      </div>
    </div>
  )
}
