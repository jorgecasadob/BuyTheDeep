/**
 * Local theme persistence
 *
 * Normalises dark/light choices, safely reads and writes local storage, and updates the document
 * and browser theme colour.
 */

// Local appearance preference only. No account field or server request is involved.
export const THEME_KEY = 'buy-the-deep-theme'
export const THEME_COLORS = Object.freeze({ dark: '#080808', light: '#f4f5f2' })
export const normalizeTheme = (value) => (value === 'light' ? 'light' : 'dark')

export function readTheme(storage) {
  try {
    return normalizeTheme((storage ?? globalThis.localStorage)?.getItem(THEME_KEY))
  } catch {
    return 'dark'
  }
}

export function saveTheme(value, storage) {
  try {
    ;(storage ?? globalThis.localStorage)?.setItem(THEME_KEY, normalizeTheme(value))
  } catch {
    /* The selected theme remains usable for this visit. */
  }
}

export function applyTheme(value, doc = globalThis.document) {
  const theme = normalizeTheme(value)
  if (!doc?.documentElement) return theme
  doc.documentElement.dataset.theme = theme
  doc.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[theme])
  return theme
}
