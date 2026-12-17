/**
 * Appearance provider and toggle
 *
 * Applies the selected dark/light theme to the document and persists it locally. The control is
 * shared by sign-in and dashboard views.
 */

import { useLayoutEffect, useMemo, useState } from 'react'
import { useLanguage } from '../lib/language-context.js'
import { ThemeContext, useTheme } from '../lib/theme-context.js'
import { applyTheme, readTheme, saveTheme } from '../lib/theme.js'

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => readTheme())
  useLayoutEffect(() => {
    applyTheme(theme)
    saveTheme(theme)
  }, [theme])
  const context = useMemo(
    () => ({
      theme,
      toggleTheme: () => setTheme((previous) => (previous === 'dark' ? 'light' : 'dark')),
    }),
    [theme],
  )
  return <ThemeContext.Provider value={context}>{children}</ThemeContext.Provider>
}

export function ThemeSwitch() {
  const { theme, toggleTheme } = useTheme()
  const { t } = useLanguage()
  const dark = theme === 'dark'
  return (
    <button
      type="button"
      className="glass-secondary inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 px-3 text-xs font-semibold text-neutral-200"
      aria-label={dark ? t('Switch to light mode') : t('Switch to dark mode')}
      onClick={toggleTheme}
    >
      <span aria-hidden="true" className="theme-glyph text-base leading-none text-brand-gold-soft">
        {dark ? '☀' : '☾'}
      </span>
      <span>{dark ? t('Light') : t('Dark')}</span>
    </button>
  )
}
