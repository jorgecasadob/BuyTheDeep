/**
 * Before-render theme initialisation
 *
 * Restores the local theme ahead of the React bundle while remaining compatible with the hosted
 * same-origin script policy.
 */

// Same-origin, pre-paint bootstrap; also works under the hosted script-src 'self' policy.
// Keep the storage key and theme colours in sync with src/lib/theme.js.
;(() => {
  let theme = 'dark'
  try {
    if (localStorage.getItem('buy-the-deep-theme') === 'light') theme = 'light'
  } catch {
    /* no storage */
  }
  document.documentElement.dataset.theme = theme
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', theme === 'light' ? '#f4f5f2' : '#080808')
})()
