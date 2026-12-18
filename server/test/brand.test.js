import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const root = new URL('../../', import.meta.url)
const read = (path) => readFileSync(new URL(path, root), 'utf8')

function luminance(rgb) {
  const values = rgb.map((n) => {
    const s = n / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * values[0] + 0.7152 * values[1] + 0.0722 * values[2]
}
function contrast(a, b) {
  const values = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (values[0] + 0.05) / (values[1] + 0.05)
}
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

test('Buy the Deep chart icon, byline and same-origin device icons are shared across the app', () => {
  const assets = [
    ['buy-the-deep-icon.png', 512],
    ['buy-the-deep-favicon.png', 64],
    ['buy-the-deep-touch.png', 180],
  ]
  for (const [file, size] of assets) {
    const img = readFileSync(new URL('public/' + file, root))
    assert.equal(img.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
    assert.equal(img.subarray(12, 16).toString(), 'IHDR')
    assert.equal(img.readUInt32BE(16), size)
    assert.equal(img.readUInt32BE(20), size)
  }
  // Pin the final standalone artwork; do not silently substitute another logo.
  const icon = readFileSync(new URL('public/buy-the-deep-icon.png', root))
  assert.equal(
    createHash('sha256').update(icon).digest('hex'),
    '9f2efc090178f28ff4f61f7e86e990171afe51f411aebe2aa1e84eed4c7b9ab7',
  )
  assert.equal(existsSync(new URL('public/caroni-trading.webp', root)), false)
  const html = read('index.html')
  assert.match(html, /rel="icon" href="\/buy-the-deep-favicon\.png"/)
  assert.match(html, /rel="apple-touch-icon" href="\/buy-the-deep-touch\.png"/)
  assert.doesNotMatch(html, /caroni-trading\.webp/)
  const brand = read('src/components/Brand.jsx')
  assert.match(brand, /buy-the-deep-icon\.png/)
  assert.match(brand, /BY CARONI TRADING/)
  assert.match(brand, /text-brand-emerald">DEEP\./)
  assert.match(brand, /width="512"\s+height="512"/)
  assert.doesNotMatch(brand, /caroni-trading\.webp/)
  assert.match(
    read('src/index.css'),
    /\.brand-mark\s*\{[^}]*object-fit:\s*contain;[^}]*border-radius:\s*22%/s,
  )
  assert.match(
    read('src/App.jsx'),
    /<Brand\s+onHome=\{goHome\}\s+homeLabel=\{t\(['"]Buy the Deep — Back to home['"]\)\}\s*\/>/,
  )
  assert.match(read('src/components/AuthGate.jsx'), /<Brand\s+auth\s*\/>/)
})

test('emerald, gold and muted copy have readable contrast on black and graphite', () => {
  const css = read('src/index.css')
  const color = (name) =>
    rgb(css.match(new RegExp('--color-brand-' + name + ': (#[0-9a-f]{6});', 'i'))[1])
  assert.deepEqual(color('emerald'), rgb('#009f72'))
  const primary = css.match(
    /\.glass-primary\s*\{[^}]*background: linear-gradient\(180deg, rgb\([^)]*\), rgb\((\d+) (\d+) (\d+) \/ (\d+)%\)\)/s,
  )
  assert.ok(primary, 'primary glass must specify a translucent gradient')
  const opacity = Number(primary[4]) / 100
  for (const background of [color('base'), color('panel')]) {
    assert.ok(contrast(color('gold'), background) >= 4.5)
    assert.ok(contrast(color('gold-soft'), background) >= 4.5)
    assert.ok(contrast(color('muted'), background) >= 4.5)
    assert.ok(contrast(color('emerald'), background) >= 4.5)
    assert.ok(contrast(color('emerald-soft'), background) >= 4.5)
    // The dimmer endpoint of the translucent primary gradient, composited
    // over the matte background, is still readable with black text.
    const bottom = primary
      .slice(1, 4)
      .map((n, i) => Number(n) * opacity + background[i] * (1 - opacity))
    assert.ok(contrast(rgb('#080808'), bottom) >= 4.5)
  }
  assert.ok(contrast(color('emerald-soft'), color('emerald-wash')) >= 4.5)
  assert.match(css, /-webkit-backdrop-filter: blur\(12px\)/)
  assert.match(css, /prefers-reduced-motion: reduce/)
  assert.match(css, /glass-primary:disabled/)
  assert.match(css, /:focus-visible/)
})

test('brand control colors do not replace gain, loss or screening states', () => {
  assert.match(
    read('src/components/TradingLog.jsx'),
    /Number\(n\)\s*>\s*0\s*\?\s*'text-brand-emerald-soft'\s*:\s*Number\(n\)\s*<\s*0\s*\?\s*'text-rose-400'/,
  )
  assert.match(
    read('src/components/QuotePanel.jsx'),
    /quote\.changePct\s*>\s*0\s*\?\s*'text-brand-emerald-soft'\s*:\s*quote\.changePct\s*<\s*0\s*\?\s*'text-rose-400'/,
  )
  assert.match(
    read('src/components/CompanyAnalysis.jsx'),
    /pass:\s*'bg-brand-emerald-wash text-brand-emerald-soft',\s*fail:\s*'bg-rose-950 text-rose-300'/,
  )
  assert.match(read('src/components/RiskDisclosure.jsx'), /Your capital is at risk/)
})

// The header control navigates within the current session instead of reloading.
test('dashboard logo returns to the scanner and scrolls to the top even when already home', () => {
  const source = read('src/App.jsx')
  const home = source.match(/function goHome\(\) \{([^}]+\}[^}]+)\}/)?.[1]
  assert.ok(home)
  assert.match(home, /setActiveTab\('scanner'\)/)
  assert.match(home, /window\.scrollTo\(\{\s*top:\s*0,\s*behavior:\s*'auto'\s*\}\)/)
  assert.doesNotMatch(home, /location|reload|fetch/)
  assert.match(
    read('src/components/Brand.jsx'),
    /type: 'button', onClick: activateHome, 'aria-label': homeLabel/,
  )
})
