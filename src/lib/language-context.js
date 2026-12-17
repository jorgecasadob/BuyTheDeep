/**
 * Language context
 *
 * Defines the shared React context and hook used by feature components to access translation and
 * locale functions.
 */

import { createContext, useContext } from 'react'
import { translate, translateError } from './i18n.js'
export const LanguageContext = createContext({
  language: 'en',
  locale: 'en-US',
  setLanguage: () => {},
  t: (k, v) => translate('en', k, v),
  company: (n) => n,
  reason: (n) => n,
  errorText: (n) => translateError('en', n),
})
export function useLanguage() {
  return useContext(LanguageContext)
}
