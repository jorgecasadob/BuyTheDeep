import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import {
  THEME_KEY,
  THEME_COLORS,
  normalizeTheme,
  readTheme,
  saveTheme,
  applyTheme,
} from '../../src/lib/theme.js'

const read = (file) => readFileSync(new URL('../../' + file, import.meta.url), 'utf8')
function docFixture() {
  const meta = { content: '' }
  return {
    documentElement: { dataset: {} },
    meta,
    querySelector(selector) {
      assert.equal(selector, 'meta[name="theme-color"]')
      return {
        setAttribute(key, value) {
          assert.equal(key, 'content')
          meta.content = value
        },
      }
    },
  }
}
function storageFixture(saved) {
  const map = new Map([
    [THEME_KEY, saved],
    ['buy-the-deep-language', 'es'],
    ['account-token', 'untouched'],
  ])
  return { getItem: (key) => map.get(key), setItem: (key, value) => map.set(key, value), map }
}

test('dark is default, stored valid preferences restore and switching storage leaves auth and language intact', () => {
  assert.equal(normalizeTheme(undefined), 'dark')
  assert.equal(normalizeTheme('other'), 'dark')
  assert.equal(readTheme(storageFixture(null)), 'dark')
  const storage = storageFixture('light')
  assert.equal(readTheme(storage), 'light')
  saveTheme('dark', storage)
  assert.equal(readTheme(storage), 'dark')
  saveTheme('light', storage)
  assert.equal(readTheme(storage), 'light')
  assert.equal(storage.map.get('buy-the-deep-language'), 'es')
  assert.equal(storage.map.get('account-token'), 'untouched')
  saveTheme('<script>', storage)
  assert.equal(storage.map.get(THEME_KEY), 'dark')
})

test('blocked browser storage cannot prevent using either theme for the current visit', () => {
  const storage = {
    getItem() {
      throw Error('blocked')
    },
    setItem() {
      throw Error('blocked')
    },
  }
  assert.equal(readTheme(storage), 'dark')
  assert.doesNotThrow(() => saveTheme('light', storage))
  const doc = docFixture()
  assert.equal(applyTheme('light', doc), 'light')
  assert.equal(doc.documentElement.dataset.theme, 'light')
  assert.equal(doc.meta.content, THEME_COLORS.light)
  assert.equal(applyTheme('dark', doc), 'dark')
  assert.equal(doc.documentElement.dataset.theme, 'dark')
  assert.equal(doc.meta.content, THEME_COLORS.dark)
  assert.equal(applyTheme('invalid', doc), 'dark')
  assert.equal(applyTheme('light', null), 'light')
})

test('the same-origin bootstrap restores the correct theme and browser bar before the React bundle without inline scripts', () => {
  const bootstrap = read('public/theme-init.js')
  const html = read('index.html')
  assert.match(html, /<html lang="en" data-theme="dark">/)
  assert.ok(html.indexOf('src="/theme-init.js"') < html.indexOf('src="/src/main.jsx"'))
  assert.match(html, /<script src="\/theme-init\.js"><\/script>/)
  assert.match(read('server/lib/hosted.js'), /script-src 'self'/)
  for (const value of ['light', 'dark', null, 'invalid']) {
    const doc = docFixture()
    runInNewContext(bootstrap, { document: doc, localStorage: storageFixture(value) })
    const expected = normalizeTheme(value)
    assert.equal(doc.documentElement.dataset.theme, expected)
    assert.equal(doc.meta.content, THEME_COLORS[expected])
  }
  const doc = docFixture()
  runInNewContext(bootstrap, {
    document: doc,
    localStorage: {
      getItem() {
        throw Error('blocked')
      },
    },
  })
  assert.equal(doc.documentElement.dataset.theme, 'dark')
})

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
function luminance(hex) {
  const [r, g, b] = rgb(hex).map((n) => {
    const s = n / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function contrast(a, b) {
  const values = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (values[0] + 0.05) / (values[1] + 0.05)
}

test('light palette keeps text, brand, gains, losses and caveats readable on all light surfaces', () => {
  const css = read('src/index.css')
  const light = css.match(/:root\[data-theme=['"]light['"]\]\s*\{([^}]+)\}/s)[1]
  const colors = Object.fromEntries(
    [...light.matchAll(/--color-([\w-]+): (#[0-9a-f]{6});/g)].map(([, name, color]) => [
      name,
      color,
    ]),
  )
  const surfaces = ['brand-base', 'brand-panel', 'neutral-950', 'brand-intro-end']
  for (const foreground of [
    'neutral-100',
    'neutral-200',
    'neutral-300',
    'neutral-400',
    'brand-muted',
    'brand-gold',
    'brand-gold-soft',
    'brand-emerald',
    'brand-emerald-soft',
    'amber-200',
    'amber-300',
    'rose-200',
    'rose-300',
    'rose-400',
    'emerald-200',
  ]) {
    for (const background of surfaces) {
      assert.ok(
        contrast(colors[foreground], colors[background]) >= 4.5,
        `${foreground} / ${background}`,
      )
    }
  }
  for (const [text, background] of [
    ['brand-emerald-soft', 'brand-emerald-wash'],
    ['emerald-200', 'emerald-950'],
    ['rose-300', 'rose-950'],
    ['rose-200', 'rose-950'],
    ['amber-200', 'amber-950'],
    ['amber-300', 'amber-950'],
    ['brand-gold-soft', 'brand-gold-wash'],
  ])
    assert.ok(contrast(colors[text], colors[background]) >= 4.5, `${text} / ${background}`)
  assert.equal(colors['brand-base'], THEME_COLORS.light)
  assert.ok(contrast(colors['neutral-700'], colors['neutral-950']) >= 3, 'input boundary')
  const primary = css.match(/:root\[data-theme=['"]light['"]\] \.glass-primary\s*\{([^}]+)\}/s)[1]
  const [a, b] = primary.match(/linear-gradient\(180deg, (#[0-9a-f]{6}), (#[0-9a-f]{6})\)/).slice(1)
  for (const endpoint of [a, b])
    assert.ok(contrast('#ffffff', endpoint) >= 4.5, 'white primary action text')
  assert.match(primary, /color: #ffffff/)
  assert.match(light, /color-scheme: light/)
  assert.match(css, /@supports not \(background: color-mix/)
})

test('theme navigation is available before login and after login without changing authentication or risk version', () => {
  assert.match(read('src/main.jsx'), /<ThemeProvider>\s*<LanguageProvider>\s*<AuthGate>/)
  assert.match(
    read('src/components/Theme.jsx'),
    /setTheme\(\s*\(?previous\)?\s*=>\s*\(?previous\s*===\s*'dark'\s*\?\s*'light'\s*:\s*'dark'\)?\s*\)/,
  )
  assert.match(read('src/components/Theme.jsx'), /onClick=\{toggleTheme\}/)
  for (const path of ['src/App.jsx', 'src/components/AuthGate.jsx'])
    assert.match(read(path), /<ThemeSwitch\s*\/>/)
  assert.match(
    read('src/components/BetaPrivacy.jsx'),
    /Your language and appearance choices are stored on this device/,
  )
})
