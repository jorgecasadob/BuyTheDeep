/**
 * Optional demographic selector
 *
 * Offers the supported response values or an empty response. A missing answer is not inferred.
 */

import { useLanguage } from '../lib/language-context.js'
import { SEX_OPTIONS } from '../lib/sex.js'

export default function SexSelect({ id = 'sex', value = '', onChange, disabled = false }) {
  const { t } = useLanguage()
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-neutral-300">
        {t('Sex') + ' '}
        <span className="font-normal text-brand-muted">{t('(optional)')}</span>
      </label>
      <select
        id={id}
        name="sex"
        disabled={disabled}
        value={value || ''}
        onChange={(event) => onChange(event.target.value)}
        aria-describedby={id + '-purpose'}
        className="mt-1.5 w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-3 text-sm text-neutral-100 outline-none focus:border-brand-emerald-soft disabled:opacity-50"
      >
        <option value="">{t('Select')}</option>
        {SEX_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {t(option.label)}
          </option>
        ))}
      </select>
      <p id={id + '-purpose'} className="mt-1 text-[11px] leading-relaxed text-neutral-400">
        {t(
          'Used for internal, aggregate audience statistics. You can skip or change this in your account.',
        )}
      </p>
    </div>
  )
}
