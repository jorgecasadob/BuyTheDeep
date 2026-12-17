/**
 * Country selector
 *
 * Displays translated country names while returning stable ISO country codes for validation and
 * storage.
 */

import { useLanguage } from '../lib/language-context.js'
import { COUNTRY_CODES } from '../lib/countries.js'
export default function CountrySelect({
  id = 'country',
  value,
  onChange,
  disabled = false,
  required = true,
  className = '',
}) {
  const { t, locale } = useLanguage()
  const names = new Intl.DisplayNames([locale], { type: 'region' })
  const countries = COUNTRY_CODES.map((code) => ({ code, name: names.of(code) || code })).sort(
    (a, b) => a.name.localeCompare(b.name, locale),
  )
  return (
    <label htmlFor={id} className="block min-w-0 text-xs font-medium text-neutral-300">
      {t('Country of residence') + ' '}
      <select
        id={id}
        name="country"
        autoComplete="country"
        className={
          'mt-1.5 w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-3 text-sm text-neutral-100 outline-none focus:border-brand-emerald-soft disabled:opacity-50 ' +
          className
        }
        value={value || ''}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        required={required}
      >
        <option value="" disabled>
          {t('Select country')}
        </option>
        {countries.map(({ code, name }) => (
          <option key={code} value={code}>
            {name}
          </option>
        ))}
      </select>
    </label>
  )
}
