/**
 * Language provider and selector
 *
 * Resolves and stores the English/Spanish preference, updates the document language, and supplies
 * translated labels and locale-specific formatting.
 */

import { useEffect, useMemo, useState } from 'react'
import { LanguageContext, useLanguage } from '../lib/language-context.js'
import {
  LANGUAGE_KEY,
  selectLanguage,
  localeFor,
  translate,
  translateCompany,
  translateReason,
  translateError,
} from '../lib/i18n.js'

function initialLanguage() {
  let saved
  try {
    saved = globalThis.localStorage?.getItem(LANGUAGE_KEY)
  } catch {
    /* storage disabled */
  }
  return selectLanguage(saved, globalThis.navigator?.language)
}

export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState(initialLanguage)
  useEffect(() => {
    document.documentElement.lang = language
    try {
      localStorage.setItem(LANGUAGE_KEY, language)
    } catch {
      /* still works for this visit */
    }
  }, [language])
  const context = useMemo(
    () => ({
      language,
      locale: localeFor(language),
      setLanguage: (next) => {
        if (next === 'en' || next === 'es') setLanguage(next)
      },
      t: (key, values) => translate(language, key, values),
      company: (name) => translateCompany(language, name),
      reason: (value) => translateReason(language, value),
      errorText: (value) => translateError(language, value),
    }),
    [language],
  )
  return <LanguageContext.Provider value={context}>{children}</LanguageContext.Provider>
}
export function LanguageSwitch() {
  const { language, setLanguage, t } = useLanguage()
  return (
    <div
      role="group"
      aria-label={t('Language')}
      className="inline-flex shrink-0 gap-0.5 rounded-full border border-brand-line bg-neutral-950 p-1"
    >
      {[
        ['en', 'EN', 'English'],
        ['es', 'ES', 'Español'],
      ].map(([value, label, name]) => (
        <button
          key={value}
          type="button"
          lang={value}
          aria-label={name}
          aria-pressed={language === value}
          className="glass-segment min-h-11 min-w-11 px-2.5 text-xs font-bold text-neutral-300"
          onClick={() => setLanguage(value)}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
