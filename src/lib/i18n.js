/**
 * Internationalisation helpers
 *
 * Selects the interface language and locale, interpolates translation keys, and formats known
 * demo names and safe error messages.
 */

import { spanish } from './translations-es.js'

export const LANGUAGE_KEY = 'buy-the-deep-language'
export function selectLanguage(saved, browserLanguage) {
  return ['en', 'es'].includes(saved)
    ? saved
    : /^es(?:-|$)/i.test(browserLanguage || '')
      ? 'es'
      : 'en'
}
export function localeFor(language) {
  return language === 'es' ? 'es-ES' : 'en-US'
}

export function translate(language, key, values = {}) {
  if (typeof key !== 'string') return key
  const phrase = language === 'es' && Object.hasOwn(spanish, key) ? spanish[key] : key
  return phrase.replace(/\{(\w+)\}/g, (original, name) =>
    Object.hasOwn(values, name) ? String(values[name]) : original,
  )
}

// Provider/company names remain untouched unless they are our own fictional labels.
export function translateCompany(language, name) {
  if (language !== 'es') return name
  const match =
    typeof name === 'string' &&
    name.match(/^Fictional (Technology|Industrials|Consumer Cyclical|Healthcare) Company (\d+)$/)
  return match
    ? translate(language, 'Fictional {sector} Company {number}', {
        sector: translate(language, match[1]).toLowerCase(),
        number: match[2],
      })
    : name
}
export function translateReason(language, reason) {
  if (language === 'es' && typeof reason === 'string' && reason.startsWith('Quote unavailable: ')) {
    return translate(language, 'Quote unavailable: {missing}', {
      missing: reason
        .slice(19)
        .split(', ')
        .map((x) => translate(language, x))
        .join(', '),
    })
  }
  return translate(language, reason)
}
export function translateError(language, message) {
  if (!message) return message
  if (Object.hasOwn(spanish, message)) return translate(language, message)
  // Never expose arbitrary provider/debug messages.
  return translate(language, 'An error occurred. Please try again.')
}
