/**
 * Pre-login support link
 *
 * Exposes the public support inbox on authentication screens, including when a user cannot sign
 * in.
 */

import { useLanguage } from '../lib/language-context.js'
import { INSTAGRAM_HANDLE, INSTAGRAM_URL, SUPPORT_EMAIL, supportMailto } from '../lib/support.js'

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

export default function SupportLink() {
  const { t } = useLanguage()
  return (
    <div className="flex flex-col items-center">
      <a
        href={supportMailto(t('Account help'))}
        className="inline-flex min-h-11 max-w-full flex-col items-center justify-center gap-1 py-2 text-xs font-semibold text-brand-emerald-soft underline underline-offset-4"
      >
        <span>{t('Need help? Contact support')}</span>
        <span className="break-all font-normal">{SUPPORT_EMAIL}</span>
      </a>
      <InstagramLink />
    </div>
  )
}
