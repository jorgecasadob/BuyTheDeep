/**
 * Pre-login support link
 *
 * Exposes the public support inbox on authentication screens, including when a user cannot sign
 * in.
 */

import { useLanguage } from '../lib/language-context.js'
import { SUPPORT_EMAIL, supportMailto } from '../lib/support.js'

export default function SupportLink() {
  const { t } = useLanguage()
  return (
    <a
      href={supportMailto(t('Account help'))}
      className="inline-flex min-h-11 max-w-full flex-col items-center justify-center gap-1 py-2 text-xs font-semibold text-brand-emerald-soft underline underline-offset-4"
    >
      <span>{t('Need help? Contact support')}</span>
      <span className="break-all font-normal">{SUPPORT_EMAIL}</span>
    </a>
  )
}
