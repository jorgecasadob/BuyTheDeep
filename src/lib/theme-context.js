/**
 * Theme context
 *
 * Exposes the shared appearance preference and toggle through a React hook.
 */

import { createContext, useContext } from 'react'

export const ThemeContext = createContext({ theme: 'dark', toggleTheme: () => {} })
export function useTheme() {
  return useContext(ThemeContext)
}
