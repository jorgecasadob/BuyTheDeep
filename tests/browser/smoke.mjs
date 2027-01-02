/**
 * Browser release checks for the compiled React UI served by real Flask.
 *
 * The Supabase SDK uses an isolated fixture through Playwright interception.
 * No external network, real accounts, email or market data are used.
 */
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { randomInt } from 'node:crypto'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const port = process.env.TEST_PORT || String(randomInt(43000, 49000))
const origin = 'http://127.0.0.1:' + port
const owner = 'owner@example.test'
const guest = 'guest@example.test'
const password = 'Test-only-password-123'
const newPassword = 'New-test-password-456'
const server = spawn('.venv/bin/python', ['tests/browser/fixture.py'], {
  env: { ...process.env, PYTHONPATH: '.', TEST_PORT: port },
  stdio: ['ignore', 'ignore', 'pipe'],
})
let log = ''
server.stderr.on('data', (data) => (log = (log + data.toString()).slice(-9000)))
let browser, page
const errors = []
const unexpected = []
const checks = []
const button = (name, root = page) => root.getByRole('button', { name, exact: true })
const waitText = (content, root = page) =>
  root.getByText(content, { exact: true }).first().waitFor()
const heading = (name) => page.getByRole('heading', { name, exact: true }).first().waitFor()
const input = (id) => page.locator('#' + id)
const nav = (name) => button(name).click()
const check = (description) => {
  checks.push(description)
  console.log('PASS', description)
}
const control = async (data = {}) => {
  const response = await fetch(origin + '/__test/control', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(data),
  })
  assert(response.ok)
  return response.json()
}
async function context(options = {}) {
  const ctx = await browser.newContext({ locale: 'en-US', ...options })
  // Intercept the SDK's provider calls but allow the real application API.
  await ctx.route('**/*', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    if (url.origin === origin) return route.continue()
    if (url.origin !== 'https://fixture.supabase.co') {
      unexpected.push(url.origin)
      return route.abort()
    }
    const cors = {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'access-control-allow-headers': req.headers()['access-control-request-headers'] || '*',
      'access-control-expose-headers': 'content-range',
    }
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    const incoming = req.headers()
    const headers = Object.fromEntries(
      Object.entries(incoming).filter(([k]) =>
        ['authorization', 'apikey', 'accept', 'content-type', 'prefer', 'range'].includes(k),
      ),
    )
    const result = await fetch(origin + '/__test/supabase' + url.pathname + url.search, {
      method: req.method(),
      headers,
      body: req.postData() || undefined,
    })
    await route.fulfill({
      status: result.status,
      headers: { ...cors, 'content-type': 'application/json' },
      body: await result.text(),
    })
  })
  return ctx
}
async function open(ctx, fragment = '') {
  page = await ctx.newPage()
  page.on('pageerror', (err) => errors.push(err.message))
  page.setDefaultTimeout(10000)
  await page.goto(origin + fragment)
}
async function login(email, pass = password) {
  await heading('Welcome back')
  await input('email').fill(email)
  await input('password').fill(pass)
  await page.locator('form').getByRole('button', { name: 'Sign in', exact: true }).click()
}
async function acceptRisk() {
  const accept = button('Accept and continue')
  await accept.waitFor()
  assert(await accept.isDisabled())
  await page.getByRole('checkbox').check()
  await accept.click()
  await heading('Opportunity scanner')
}
async function signOut(username) {
  await page
    .locator('summary')
    .filter({ hasText: '@' + username })
    .click()
  await button('Sign out').click()
  await heading('Welcome back')
}
async function scanComplete() {
  await waitText('Scan complete')
  await page.locator('[aria-label="Rank 1"]').waitFor()
  assert((await page.locator('[aria-label^="Rank "]').count()) > 0)
}
async function closeTrade(symbol, result) {
  const row = page.getByLabel(symbol + ' open position', { exact: true })
  await row.waitFor()
  await button('Close position', row).click()
  await row.getByLabel('Total reported return (%)').fill(String(result))
  await button('Save closing result', row).click()
  await page.getByLabel(symbol + ' closed position', { exact: true }).waitFor()
}
// A focused text field smaller than 16px can trigger persistent Safari zoom.
// Chromium mobile emulation cannot simulate that Safari behavior, but the
// computed font threshold and visual viewport are portable regression checks.
async function assertPhoneViewport() {
  const fields = await page
    .locator(
      'input:visible:not([type="checkbox"], [type="radio"], [type="range"], [type="button"], [type="submit"], [type="reset"], [type="color"], [type="file"], [type="image"]), select:visible, textarea:visible',
    )
    .evaluateAll((nodes) =>
      nodes
        .filter((el) => parseFloat(getComputedStyle(el).fontSize) < 16)
        .map((el) => ({ id: el.id, name: el.name, size: getComputedStyle(el).fontSize })),
    )
  assert.deepEqual(fields, [], 'Mobile editable fields must be at least 16px')
  const { width, viewport, scale } = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth,
    scale: window.visualViewport?.scale ?? 1,
  }))
  assert(width <= viewport + 1, `Page overflows: ${width}px > ${viewport}px`)
  assert(Math.abs(scale - 1) < 0.01, `Unexpected initial or focus-induced zoom: ${scale}`)
}
async function assertMobileFits() {
  await assertPhoneViewport()
  const mismatches = await page
    .locator('.glass-primary:visible, .glass-secondary:visible, .glass-segment:visible')
    .evaluateAll((nodes) =>
      nodes
        .filter((el) => {
          if (el.closest('.section-tabs') || el.classList.contains('size-11')) return false
          const style = getComputedStyle(el)
          return el.offsetHeight < 44 || style.fontSize !== '14px' || style.fontWeight !== '600'
        })
        .map((el) => el.textContent.trim().slice(0, 40)),
    )
  assert.deepEqual(mismatches, [], 'Inconsistent action button metrics')
  const dimensions = await page.evaluate(() => ({
    actual: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth,
    overflowing: Array.from(document.querySelectorAll('body *'))
      .filter((el) => el.getBoundingClientRect().right > document.documentElement.clientWidth + 1)
      .slice(0, 12)
      .map((el) => ({
        tag: el.tagName,
        class: el.getAttribute('class'),
        right: Math.round(el.getBoundingClientRect().right),
        text: el.textContent?.slice(0, 60),
      })),
  }))
  assert(dimensions.actual <= dimensions.viewport + 1, JSON.stringify(dimensions))
}

try {
  for (let i = 0; i < 80; i++) {
    if (server.exitCode !== null) throw new Error('Fixture exited early')
    try {
      if ((await fetch(origin + '/healthz')).ok) break
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 125))
    if (i === 79) throw new Error('Fixture not ready')
  }
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  })
  // Uninvited applicants must review their details and all three declarations.
  const preview = await context()
  await preview.route('**/api/auth/config', async (route) => {
    const response = await route.fetch()
    await route.fulfill({
      response,
      json: { ...(await response.json()), registrationEnabled: false, privacy: null },
    })
  })
  await open(preview)
  await button('Register').click()
  const review = button('Review request')
  assert(await review.isDisabled())
  assert.equal(await input('password').count(), 0)
  assert.equal(await page.locator('section a[href*="body="]').count(), 0)
  await input('firstName').fill('María')
  await input('lastName').fill('Peña')
  await input('email').fill('maria+test@example.test')
  await input('age').fill('30')
  await input('username').fill('maria_test')
  await input('country').selectOption('ES')
  await input('sex').selectOption('female')
  const agreements = page.locator('fieldset details')
  for (let i = 0; i < 3; i++) {
    assert(await review.isDisabled())
    await agreements.nth(i).locator('summary').first().click()
    await agreements.nth(i).getByRole('checkbox').check()
  }
  await review.click()
  for (const theme of ['dark', 'light']) {
    if (theme === 'light') await button('Switch to light mode').click()
    for (const language of ['English', 'Español']) {
      await button(language).click()
      const link = page.getByRole('link', {
        name:
          language === 'English'
            ? 'Open default email app'
            : 'Abrir la aplicación de correo predeterminada',
      })
      await link.waitFor()
      const mail = new URL(await link.getAttribute('href'))
      assert.equal(mail.pathname, 'caroni.financials@gmail.com')
      const body = mail.searchParams.get('body')
      assert(
        body.includes('María') && body.includes('Peña') && body.includes('maria+test@example.test'),
      )
      assert(body.includes(language === 'English' ? 'Spain' : 'España'))
      assert.equal(body.split('(v').length, 4)
      for (const width of [320, 390, 1440]) {
        await page.setViewportSize({ width, height: 844 })
        const bounds = await link.boundingBox()
        const edit = await button(
          language === 'English' ? 'Edit details' : 'Editar datos',
        ).boundingBox()
        assert(bounds.height >= 44 && bounds.x >= 0 && bounds.x + bounds.width <= width)
        assert(edit.y - bounds.y - bounds.height >= 15)
      }
    }
    await button('English').click()
  }
  await button('Edit details').click()
  await input('age').fill('17')
  assert(await review.isDisabled())
  assert.equal(await page.getByRole('link', { name: 'Open default email app' }).count(), 0)
  await preview.close()
  check('Beta request validates agreements and previews a bilingual email without account creation')

  const desktop = await context({ viewport: { width: 1440, height: 900 } })
  await open(desktop)
  await heading('Welcome back')
  // Legal review is available before authentication and does not navigate away or change auth fragments.
  const beforeLegal = page.url()
  for (const title of ['Privacy policy', 'Terms of use', 'Investment risk disclaimer', 'Cookies & device storage']) {
    await page.getByRole('navigation', { name: 'Legal information' }).getByRole('button', { name: title, exact: true }).click()
    const dialog = page.getByRole('dialog', { name: title })
    await dialog.waitFor()
    await dialog.getByText('Public launch draft — not yet approved or in force.', { exact: false }).waitFor()
    await dialog.getByRole('button', { name: 'Close', exact: true }).click()
    await dialog.waitFor({ state: 'hidden' })
    assert.equal(page.url(), beforeLegal)
  }
  assert.equal((await fetch(origin + '/api/scan')).status, 401)
  await button('Español').click()
  await heading('Bienvenido de nuevo')
  await page.getByRole('navigation', { name: 'Información legal' }).getByRole('button', { name: 'Política de privacidad' }).click()
  await page.getByRole('dialog', { name: 'Política de privacidad' }).getByText(/Borrador para el lanzamiento público/).waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  assert.equal(await page.locator('html').getAttribute('lang'), 'es')
  await button('English').click()
  await button('Switch to light mode').click()
  await page.reload()
  await button('Switch to dark mode').waitFor()
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'light')
  await button('Switch to dark mode').click()
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark')
  check('Login screen, anonymous API protection, Spanish/English and persisted theme')

  await login(owner, 'Wrong-test-password')
  await page.getByRole('alert').waitFor()
  await input('password').fill(password)
  await page.locator('form').getByRole('button', { name: 'Sign in', exact: true }).click()
  await button('Decline and sign out').click()
  await heading('Welcome back')
  assert.equal((await control()).acknowledgements, 0)
  await login(owner)
  await page.route(
    '**/api/news',
    (route) =>
      route.fulfill({
        json: [
          {
            source: 'BLS',
            title: 'Employment Situation',
            kind: 'scheduled',
            at: new Date(Date.now() + 2000).toISOString(),
            url: 'https://www.bls.gov/schedule/',
          },
        ],
      }),
    { times: 1 },
  )
  await acceptRisk()
  await page.getByText(/Scheduled · US jobs report/).waitFor()
  await waitText('Official sources')
  await page.getByText(/Upcoming FOMC/).waitFor()
  check('Expired scheduled release disappears without a network refresh')
  check('Existing user can decline, sign out and accept on next login')
  await waitText('Historical beta · 20 Dec 2024')
  await page.getByRole('navigation', { name: 'Legal information' }).getByRole('button', { name: 'Privacy policy' }).click()
  await page.getByRole('dialog', { name: 'Privacy policy' }).waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  assert.equal((await control()).acknowledgements, 1)
  check('Incorrect password rejected, login, account-bound risk acknowledgement and demo warning')

  await scanComplete()
  assert.equal(await page.locator('#quote-panel > iframe').count(), 0)
  const embed = 'https://www.tradingview-widget.com/embed-widget/market-quotes/**'
  await page.route(embed, (route) =>
    route.fulfill({ contentType: 'text/html', body: '<p>Fixture quotes</p>' }),
  )
  await page.route(
    'https://www.tradingview-widget.com/embed-widget/mini-symbol-overview/**',
    (route) => route.fulfill({ contentType: 'text/html', body: '<p>Chart fixture</p>' }),
  )
  await button('Show real quotes').click()
  await page.frameLocator('#quote-panel > iframe').getByText('Fixture quotes').waitFor()
  assert.match(
    decodeURIComponent(await page.locator('#quote-panel > iframe').getAttribute('src')),
    /NASDAQ:NVDA/,
  )
  const cards = page.getByRole('region', { name: 'Market cards' })
  for (const n of [10, 20]) {
    await button(n + ' stocks').click()
    const symbols = await cards
      .locator('iframe')
      .evaluateAll((nodes) =>
        nodes.map((node) => JSON.parse(decodeURIComponent(new URL(node.src).hash.slice(1))).symbol),
      )
    const snapshot = await page.locator('#quote-panel > iframe').getAttribute('src')
    assert.equal(new Set(symbols).size, n)
    assert.deepEqual(
      symbols,
      JSON.parse(decodeURIComponent(new URL(snapshot).hash.slice(1))).symbolsGroups[0].symbols.map(
        (row) => row.name,
      ),
    )
    assert.equal(await page.locator('[aria-label^="Rank "]:visible').count(), 0)
  }
  await button('Hide quotes').click()
  assert.equal(await page.locator('#quote-panel iframe').count(), 0)
  assert.equal(await page.locator('#quote-panel > iframe').count(), 0)
  check('Isolated quote panel loads only on request')
  // Check that the floating navigation is usable over a populated scanner.
  const dock = page.locator('.section-tabs')
  await page.evaluate(() => window.scrollTo(0, 900))
  const dockTop = (await dock.boundingBox()).y
  assert(dockTop >= 0 && dockTop < 20)
  await page.evaluate(() => window.scrollTo(0, 0))
  const shortlist = page.getByRole('region', { name: 'Caroni Trading’s historical swing-trade picks' })
  await waitText('Why these picks?', shortlist)
  const philosophy = page.locator('.strategy-card')
  await waitText('Buy stocks in trouble, not companies in trouble.', philosophy)
  assert.equal(await philosophy.count(), 1, 'Display the philosophy once')
  assert(
    await philosophy.evaluate((node) =>
      Boolean(
        node.compareDocumentPosition(document.getElementById('candidate-shortlist-title')) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ),
    'Philosophy must precede the Top Picks card',
  )
  await waitText('Historical demo · Prices as of 20 December 2024; these are not current-market picks.', shortlist)
  async function checkShortlist(limit) {
    const symbols = await shortlist.locator('li strong').allTextContents()
    const cardSymbols = await page.locator('.candidate-card').evaluateAll((nodes) =>
      nodes.map((node) => node.id.replace('candidate-', '')),
    )
    assert.deepEqual(symbols, cardSymbols, 'Shortlist and cards must use the same order')
    assert(symbols.length > 0 && symbols.length <= limit)
    return symbols
  }
  const top10 = (await checkShortlist(10)).length
  const firstSymbol = (await checkShortlist(10))[0]
  await shortlist.locator('li button').first().click()
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'candidate-' + firstSymbol)
  const cardBox = await page.locator('.candidate-card').first().boundingBox()
  const dockBox = await dock.boundingBox()
  assert(cardBox.y >= dockBox.y + dockBox.height - 2, 'Card must not hide beneath navigation')
  await nav('Scanner')
  await button('Top 20').click()
  const top20 = (await checkShortlist(20)).length
  assert(top20 >= top10)
  await button('Check latest scan').click()
  await scanComplete()
  check('Automated scanner, top 10/20 controls, completion and refresh')
  const community = page.getByRole('region', { name: 'Community picks' })
  await waitText('Practice using prices from 20 December 2024, not a poll about current prices.', community)
  await button('Like AMD', community).click()
  await button('Remove like for AMD', community).waitFor()
  await waitText('My likes · 1/3', community)
  for (let n = 2; n <= 3; n++) {
    await community.locator('button[aria-label^="Like "]').first().click()
    await waitText('My likes · ' + n + '/3', community)
  }
  assert(await community.locator('button[aria-label^="Like "]').first().isDisabled())
  await button('Remove like for AMD', community).click()
  await waitText('My likes · 2/3', community)
  await button('Like AMD', community).click()
  await waitText('My likes · 3/3', community)
  await waitText('Results appear once a stock receives at least three votes.', community)
  check('Opt-in voting, three-pick limit, reversible likes and small-count suppression')
  const breakdown = page.getByText('How this score works').first()
  await breakdown.click()
  await page.getByText('7.65 / 10', { exact: true }).first().waitFor()
  await breakdown.click()
  const ideas = page.getByText('Private research ideas', { exact: true })
  await ideas.click()
  const stock = page.getByLabel('Ticker symbol', { exact: true })
  await stock.fill('AAPL')
  await page.getByLabel('Proposed horizon').selectOption('long')
  assert(await button('Submit idea').isDisabled())
  await stock.fill('amd')
  await button('Submit idea').click()
  await waitText('Saved for private review.')
  await ideas.click()
  await waitText('My idea · Long swing · over 4 weeks to 6 months')
  check('Historical alignment breakdown and private filtered proposals')

  await button('Research →').first().click()
  await heading('Company research')
  await heading('Five-year financial comparison')
  await page
    .getByText(/Historical daily closes/)
    .first()
    .waitFor()
  await page.getByText('No annual financial statements returned.').waitFor()
  const selected = await input('ticker').inputValue()
  await input('ticker').fill(selected === 'AAPL' ? 'MSFT' : 'AAPL')
  await button('Get quote').click()
  await page.getByText('Historical close only. No current price is shown.').waitFor()
  await nav('Scanner')
  await button('Research →').first().click()
  await heading('Five-year financial comparison')
  assert.equal(await input('ticker').inputValue(), selected)
  await button('Log position').first().click()
  await heading('Record an open position')
  assert.equal(await input('log-symbol').inputValue(), selected)
  await nav('Research')
  check('Reopening the same scanner result resets the quote and trading draft')
  await input('ticker').fill('AAPL')
  await button('Get quote').click()
  await page.getByText('Historical close only. No current price is shown.').waitFor()
  await button('Analyse stock').click()
  await heading('Five-year financial comparison')
  await page
    .getByText(/Historical daily closes/)
    .first()
    .waitFor()
  check('Scanner-to-research, standalone quotes, historical chart and missing annual reports')

  await button('Log position').first().click()
  await heading('Record an open position')
  const demoSymbol = await input('log-symbol').inputValue()
  assert.equal(demoSymbol, 'AAPL')
  assert.equal(await input('log-type').inputValue(), 'practice')
  await button('Record position').click()
  await closeTrade(demoSymbol, 12.5)
  await input('log-symbol').fill('NVDA')
  await input('log-type').selectOption('actual')
  await page.getByLabel('Optional target (%)').fill('10')
  await button('Record position').click()
  await waitText('1 / 1 open positions with targets')
  const openRow = page.getByLabel('NVDA open position', { exact: true })
  await button('Edit target', openRow).click()
  await openRow.getByLabel('Optional target (%)').fill('12,5')
  await button('Save target', openRow).click()
  await openRow.getByText('+12.5%', { exact: true }).waitFor()
  check('Open trade target entry and editing')
  await closeTrade('NVDA', -4)
  const nvda = page.getByLabel('NVDA closed position', { exact: true })
  await button('Edit result', nvda).click()
  await nvda.getByLabel('Total reported return (%)').fill('8')
  await button('Save closing result', nvda).click()
  await nvda
    .getByText(/\+8(?:\.0+)?%/)
    .first()
    .waitFor()
  await heading('Trading performance')
  await button('Actual').click()
  await waitText('Average return')
  assert.match(
    await page.getByRole('region', { name: 'Trading performance' }).innerText(),
    /Average return\n\+8(?:\.0+)?%/,
  )
  await button('Practice').click()
  await waitText('Average return')
  assert.match(
    await page.getByRole('region', { name: 'Trading performance' }).innerText(),
    /Average return\n\+12\.5%/,
  )
  await input('log-symbol').fill('MSFT')
  await input('log-type').selectOption('actual')
  await button('Record position').click()
  await closeTrade('MSFT', -4)
  await button('Actual').click()
  const bars = page.getByRole('group', { name: 'Returns by position' }).getByRole('button')
  await bars.nth(1).waitFor()
  assert.equal(await bars.count(), 2)
  await bars.filter({ hasText: 'MSFT' }).click()
  assert.match(await bars.filter({ hasText: 'MSFT' }).innerText(), /-4%/)
  await button('Averages').click()
  assert.equal(
    await page
      .getByRole('group', { name: 'Average reported returns by period' })
      .getByRole('button')
      .count(),
    1,
  )
  await button('Per trade').click()
  assert.equal(await bars.count(), 2)
  check('Same-day exits retain separate bars and optional grouped averages')
  await button('Practice').click()
  const yearOptions = await input('performance-year').locator('option').all()
  assert(yearOptions.length > 1)
  await input('performance-year').selectOption({ index: 1 })
  await input('performance-month').selectOption({ index: 1 })
  await button('Closed').click()
  await page.reload()
  await heading('Opportunity scanner')
  await nav('Trading log')
  await heading('Trading performance')
  assert.equal(await button('Actual').getAttribute('aria-pressed'), 'true')
  assert.equal(await button('Practice').getAttribute('aria-pressed'), 'false')
  await page.getByLabel('NVDA closed position', { exact: true }).waitFor()
  const state = await control()
  assert(
    state.trades.some(
      (entry) => entry.symbol === 'NVDA' && entry.return_pct === 8 && !entry.practice,
    ),
  )
  assert(
    state.trades.some(
      (entry) => entry.symbol === demoSymbol && entry.return_pct === 12.5 && entry.practice,
    ),
  )
  await button('Remove', nvda).click()
  await button('Cancel', nvda).click()
  await button('Remove', nvda).click()
  await button('Remove', nvda).click()
  await nvda.waitFor({ state: 'detached' })
  assert(!(await control()).trades.some((entry) => entry.symbol === 'NVDA'))
  check(
    'Practice/actual log, close, edit returns, performance and date filters, reload, cancel/remove',
  )

  await nav('User guide')
  await heading('User guide')
  await heading('How to use the app')
  assert.equal(await page.getByText('The Caroni Trading playbook').count(), 0)
  await nav('Learn')
  await page.locator('#crypto-basics-open').click()
  await heading('Crypto essentials')
  const lesson = page.getByRole('region', { name: 'Crypto essentials' })
  assert.equal(await lesson.locator('dt').count(), 4)
  for (const item of await lesson.locator('summary').all()) await item.click()
  await lesson.getByText(/17.6%/).waitFor()
  await button('Back to Learn').click()
  await page.locator('#crypto-basics-open:focus').waitFor()
  await page.locator('#markets-open').click()
  await page.locator('#markets-title').waitFor()
  await page.locator('section[aria-labelledby="markets-title"] button').first().click()
  await page.locator('#markets-open:focus').waitFor()
  check('Independent Learn pages and focus return')
  await heading('A swing-trading mindset')
  const topics = page.getByRole('navigation', { name: 'Jump to a topic' })
  const jumps = topics.getByRole('button')
  assert.equal(await jumps.count(), 8)
  for (const jump of await jumps.all()) {
    await jump.click()
    assert.equal(
      await page.evaluate(() => document.activeElement.id),
      await jump.getAttribute('aria-controls'),
    )
  }
  await button('Investment calculator', topics).click()
  const growth = page.getByRole('region', { name: 'Portfolio growth' })
  for (const horizon of [5, 10, 20]) {
    await button(horizon + ' years', growth).click()
    assert.match(
      await growth.getByRole('img').getAttribute('aria-label'),
      new RegExp('· ' + horizon + ' years'),
    )
  }
  await button('Custom stocks').click()
  const include = page.getByLabel('Include S&P 500')
  const curve = growth.locator('svg path[stroke]')
  const original = await curve.getAttribute('d')
  await include.check()
  await page.getByLabel('S&P 500 annual return (%)').fill('9')
  assert.notEqual(await curve.getAttribute('d'), original)
  await include.uncheck()
  assert.equal(await curve.getAttribute('d'), original)
  check('Topic shortcuts, monthly growth chart and mixed index allocation')
  assert.equal(await button('Open scanner').count(), 0)
  await heading('The Caroni Trading playbook')
  const playbook = page.getByRole('article', { name: 'The Caroni Trading playbook' })
  await waitText('+$750 · +7.5%', playbook)
  for (const n of [5, 8, 10]) {
    await button('+' + n + '%', playbook).click()
    await playbook.getByText('Sell 100 × $' + (100 + n), { exact: true }).waitFor()
  }
  await button('Split exit', playbook).click()
  await waitText('Sell 50 × $105', playbook)
  await waitText('Sell 50 × $110', playbook)
  const holding = page.getByRole('region', { name: 'Patience is part of the strategy' })
  await waitText('+5.5%', holding)
  await waitText('+3.43%', holding)
  await button('$100', holding).click()
  await waitText('+0.5%', holding)
  await waitText('-1.47%', holding)
  await holding.getByRole('checkbox').uncheck()
  await waitText('-1.96%', holding)
  await button('$95', holding).click()
  await waitText('-5%', holding)
  check('Dividend cash flows and real holding-period returns')
  const averaging = page.getByRole('region', { name: 'What does averaging down mean?' })
  await waitText('+5.56%', averaging)
  await waitText('-$1,000.00 · -5.26%', averaging)
  await waitText('-$3,000.00', averaging)
  await button('No purchase', averaging).click()
  await waitText('+11.11%', averaging)
  await waitText('-$1,000.00 · -10%', averaging)
  await waitText('-$2,000.00', averaging)
  await button('+50', averaging).click()
  await waitText('$96.67', averaging)
  check('Weighted average cost, unchanged immediate loss and downside exposure')
  await nav('User guide')
  await button('Open research').click()
  await heading('Company research')
  await nav('Support')
  await heading('Support')
  const whatsapp = page.getByRole('link', { name: 'Share feedback on WhatsApp' })
  const draftUrl = new URL(await whatsapp.getAttribute('href'))
  assert.equal(draftUrl.origin + draftUrl.pathname, 'https://wa.me/12025550142')
  assert.equal(await whatsapp.getAttribute('target'), '_blank')
  assert.equal(
    draftUrl.searchParams.get('text'),
    "Hi George! 👋 I'm testing Buy The Deep.\n\n📱 Device and browser:\n\n💬 Feedback:\n\n💡 Suggested improvement:",
  )
  check('WhatsApp opens a private draft without profile details')
  for (const label of ['Email support', 'Report a bug', 'Send feedback']) {
    await page.getByText(label, { exact: true }).click()
    const options = page.locator('article details[open]').filter({ hasText: label })
    const link = options.getByRole('link', { name: 'Open default email app' })
    assert.match(await link.getAttribute('href'), /^mailto:caroni\.financials@gmail\.com\?/)
    await options.getByRole('button', { name: 'Open Gmail' }).waitFor()
    await options.getByRole('button', { name: 'Copy message' }).waitFor()
  }
  await button('Buy the Deep — Back to home').click()
  await heading('Opportunity scanner')
  check('Guide navigation, support links and logo home navigation')

  await page.goBack()
  await heading('Support')
  await page.goBack()
  await heading('Company research')
  await page.goForward()
  await heading('Support')
  await page.goForward()
  await heading('Opportunity scanner')
  await nav('Learn')
  await page.locator('#markets-open').click()
  await page.locator('#markets-title').waitFor()
  await page.goBack()
  await page.locator('#markets-open:focus').waitFor()
  await page.goForward()
  await page.locator('#markets-title').waitFor()
  await nav('Scanner')
  await heading('Opportunity scanner')
  check('Browser history follows section links, logo and Learn lessons')

  // One gesture should dismiss the account panel and still reach its target.
  const trigger = page.locator('header summary')
  const menuOpen = () => page.locator('header details').evaluate((el) => el.open)
  await trigger.click()
  await page.locator('header details p').first().click()
  assert(await menuOpen())
  await page.keyboard.press('Escape')
  assert(!(await menuOpen()))
  assert(await trigger.evaluate((el) => document.activeElement === el))
  await trigger.click()
  await nav('User guide')
  await heading('User guide')
  assert(!(await menuOpen()))
  const home = button('Buy the Deep — Back to home')
  // Press the icon itself. Only the enclosing home button should scale.
  await home.locator('img').hover()
  await page.mouse.down()
  assert(await home.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a < 1))
  assert(await home.locator('img').evaluate((el) => getComputedStyle(el).transform === 'none'))
  await page.mouse.up()
  assert.equal(await home.locator('img').evaluate((el) => el.getAnimations().length), 0)
  await heading('Opportunity scanner')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await home.press('Enter')
  assert(await home.evaluate((el) => getComputedStyle(el).transitionDuration === '0s'))
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await trigger.click()
  await home.focus()
  assert(!(await menuOpen()))
  check('Account dismissal, focus return, home feedback and reduced motion')
  await trigger.click()
  await button('Account settings').click()
  await heading('Personal information')
  assert(!(await menuOpen()))
  await page.goBack()
  await heading('Opportunity scanner')
  await page.goForward()
  await heading('Personal information')
  await input('profile-first').fill('Updated')
  await input('profile-age').fill('36')
  await input('profile-country').selectOption('IT')
  await input('profile-sex').selectOption('female')
  await button('Save personal information').click()
  await waitText('Your profile has been saved.')
  await input('new-email').fill('updated@example.test')
  await button('Request email change').click()
  await page.getByText(/Email change requested/).waitFor()
  assert(
    (await control()).profiles.some(
      (p) =>
        p.first_name === 'Updated' && p.age === 36 && p.country_code === 'IT' && p.sex === 'female',
    ),
  )
  await signOut('test_owner')
  await button('Register').click()
  await heading('Create your account')
  await button(
    'Sign in',
    page.locator('[aria-pressed]').locator('..').filter({ hasText: 'Register' }).first(),
  ).click()
  check('Profile edits, email-change request and logout')

  await button('Forgot password?').click()
  await input('email').fill(owner)
  await button('Send reset link').click()
  await page.getByText(/a reset link has been requested/).waitFor()
  assert((await control()).mail.some((m) => m.kind === 'recovery' && m.email === owner))
  const session = await control({ action: 'recover', email: owner })
  // Opening the email link is a fresh document navigation, not a hash-only SPA change.
  await page.close()
  page = await desktop.newPage()
  page.on('pageerror', (err) => errors.push(err.message))
  page.setDefaultTimeout(10000)
  await page.goto(
    origin +
      '/#' +
      new URLSearchParams({
        access_token: session.access_token,
        refresh_token: session.refresh_token,
        expires_in: String(session.expires_in),
        expires_at: String(session.expires_at),
        token_type: 'bearer',
        type: 'recovery',
      }),
  )
  await heading('Choose a new password')
  await input('password').fill(newPassword)
  await input('passwordConfirm').fill(newPassword)
  await button('Update password').click()
  await heading('Password updated')
  await button('Return to sign in').click()
  await login(owner, newPassword)
  await heading('Opportunity scanner')
  check('Password-reset request, simulated recovery link, new password and re-login')
  const paying = await context({ viewport: { width: 360, height: 800 } })
  let plan = 'eligible'
  await paying.route('**/api/account', async (route) => {
    const response = await route.fetch()
    await route.fulfill({
      response,
      json: {
        ...(await response.json()),
        tipsEnabled: true,
        premium: { state: plan, trialEnd: '2099-01-01T00:00:00Z' },
      },
    })
  })
  await paying.route('**/api/billing/trial', async (route) => {
    plan = 'trial'
    await route.fulfill({ json: { state: plan } })
  })
  await open(paying)
  await login(owner, newPassword)
  await heading('Buy The Deep Premium')
  await assertMobileFits()
  assert.equal(await button('Scanner').count(), 0)
  await button('Support').click()
  await button('Account settings').click()
  await button('Start 24-hour free trial').click()
  await heading('Opportunity scanner')
  await nav('Support')
  await button('Tip US$5').waitFor()
  plan = 'locked'
  await page.goto(origin + '/?billing=return')
  await button('Subscribe').waitFor()
  assert.equal(await button('Start 24-hour free trial').count(), 0)
  await paying.close()
  check('24-hour trial, tip, locked return and account access')
  const group = await context({ viewport: { width: 360, height: 800 } })
  await group.route('**/api/auth/config', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, json: { ...(await response.json()), applications: true } })
  })
  const token = 'a'.repeat(64)
  await open(group, '#join=' + token)
  await heading('Create your account')
  await waitText(
    'Group invitation · Register and confirm your email for instant access. You must be 18 or older.',
  )
  await input('email').fill('group@example.test')
  await input('firstName').fill('Group')
  await input('lastName').fill('Tester')
  await input('username').fill('group_tester')
  await input('age').fill('28')
  await input('country').selectOption('ES')
  await input('sex').selectOption('female')
  await input('password').fill(password)
  for (const doc of await page.locator('fieldset details').all()) {
    await doc.locator('summary').first().click()
    await doc.getByRole('checkbox').check()
  }
  const confirmPassword = input('passwordConfirm')
  assert(
    await confirmPassword.evaluate(
      (field) => field.required && field.autocomplete === 'new-password',
    ),
  )
  await confirmPassword.fill(password + 'x')
  await waitText('The passwords do not match.')
  assert(await button('Create account').isDisabled())
  await button('Español').click()
  await waitText('Confirmar contraseña')
  await waitText('Las contraseñas no coinciden.')
  await assertMobileFits()
  await button('English').click()
  await confirmPassword.fill(password)
  assert(await button('Create account').isEnabled())
  check('Group registration catches mismatched passwords in both languages')
  const sent = page.waitForRequest(
    (r) => r.method() === 'POST' && r.url().includes('/auth/v1/signup'),
  )
  await button('Create account').click()
  const payload = (await sent).postDataJSON()
  assert(!('passwordConfirm' in payload || 'passwordConfirm' in payload.data))
  assert.equal(payload.data.group_invite, token)
  assert.equal(payload.data.application, undefined)
  await waitText('Check your email for a confirmation link, then return to sign in.')
  assert.equal(new URL(page.url()).hash, '')
  assert.equal((await control()).acknowledgements, 2)
  await control({ action: 'confirm', email: 'group@example.test' })
  await login('group@example.test')
  await heading('Opportunity scanner')
  await group.close()
  check('Group link opens signup, preserves agreements and skips the approval queue')

  // Review mode uses the real signup form directly, without opening a mail client.
  const queue = await context({ viewport: { width: 360, height: 800 } })
  await queue.route('**/api/auth/config', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, json: { ...(await response.json()), applications: true } })
  })
  await open(queue)
  await button('Register').click()
  assert.equal(await button('Need an invitation? Request beta access').count(), 0)
  await input('password').waitFor()
  await waitText(
    'Register once and confirm your email. We will email you when approved. You must be 18 or older.',
  )
  await queue.route('**/api/account', (route) =>
    route.fulfill({
      status: 403,
      json: {
        code: 'PENDING',
        message: 'Your email is verified. We will email you when your beta access is approved.',
      },
    }),
  )
  await button('Sign in').first().click()
  await login(owner, newPassword)
  await heading('Pending approval')
  assert.equal(await button('Trading Log').count(), 0)
  await queue.close()
  check('Single registration and restricted pending screen')

  const reviewer = await context()
  await reviewer.route('**/api/account', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, json: { ...(await response.json()), reviewer: true } })
  })
  const actions = []
  await reviewer.route('**/api/beta/review', (route) => {
    const data = route.request().postDataJSON()
    actions.push(data)
    return route.fulfill({
      json:
        data.action === 'list'
          ? [{ id: 'sample', name: 'Test Guest', email: guest, approved: false }]
          : { status: 'sent' },
    })
  })
  await open(reviewer)
  await login(owner, newPassword)
  await page.getByText('Beta applications', { exact: true }).click()
  await button('Approve & welcome').click()
  await waitText('Approved. Brevo accepted the welcome email.')
  assert.deepEqual(actions, [{ action: 'list' }, { action: 'approve', id: 'sample' }])
  await reviewer.close()
  check('Owner queue approves by ID and shows delivery status')

  // New independent mobile user exercises invitations and account isolation.
  const mobile = await context({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })
  await open(mobile)
  await heading('Welcome back')
  // Verify a fresh login at compact, standard and large phone widths,
  // including landscape, before entering any credentials.
  for (const [width, height] of [
    [320, 720],
    [390, 844],
    [430, 932],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height })
    await assertPhoneViewport()
    await input('email').focus()
    await assertPhoneViewport()
    await input('password').focus()
    await assertPhoneViewport()
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await button('Español').click()
  await heading('Bienvenido de nuevo')
  await assertPhoneViewport()
  await button('English').click()
  await button('Register').click()
  await assertPhoneViewport()
  await button('Need an invitation? Request beta access').click()
  assert.equal(await input('password').count(), 0)
  await button('Already invited? Create account').click()
  await input('email').fill('uninvited@example.test')
  const submit = button('Create account')
  const docs = page.locator('fieldset details')
  for (let i = 0; i < 3; i++) {
    assert(await submit.isDisabled())
    await docs.nth(i).locator('summary').first().click()
    await docs.nth(i).getByRole('checkbox').check()
  }
  assert(await submit.isEnabled())
  check('Registration requires three separate declarations')
  await input('firstName').fill('Beta')
  await input('lastName').fill('Tester')
  await input('username').fill('beta_tester')
  await input('age').fill('28')
  await input('country').selectOption('ES')
  await input('sex').selectOption('female')
  await input('password').fill(password)
  await input('passwordConfirm').fill(password)
  await button('Create account').click()
  await page.getByRole('alert').waitFor()
  assert(!(await control()).profiles.some((p) => p.username === 'beta_tester'))
  await input('email').fill(guest)
  assert(await submit.isDisabled())
  assert.equal(await docs.locator('input:checked').count(), 0)
  for (let i = 0; i < 3; i++) await docs.nth(i).getByRole('checkbox').check()
  assert(await submit.isEnabled())
  await button('Create account').click()
  await waitText('Check your email for a confirmation link, then return to sign in.')
  await control({ action: 'confirm', email: guest })
  await login(guest)
  await heading('Opportunity scanner')
  assert.equal((await control()).acknowledgements, 3)
  await nav('Crypto')
  await heading('Crypto overview')
  await waitText('Simulated')
  assert.equal(await page.getByText('Simulated', { exact: true }).count(), 4)
  await button('Also show BNB').click()
  assert.equal(await page.getByText('Simulated', { exact: true }).count(), 5)
  await button('30D').click()
  const chart = page.getByRole('slider').first()
  await chart.press('Home')
  assert.equal(await chart.getAttribute('aria-valuenow'), '336')
  await chart.press('End')
  assert.equal(await chart.getAttribute('aria-valuenow'), '365')
  check('Practice chart windows and cursor')
  await waitText('Public releases')
  await button('Next story').click()
  await page.getByText(/Upcoming FOMC/).waitFor()
  await button('Previous story').click()
  await page.getByText(/Sample policy release/).waitFor()
  await assertMobileFits()
  await nav('Scanner')
  check('Signup receipt, crypto and news controls')
  await scanComplete()
  const memberPicks = page.getByRole('region', { name: 'Community picks' })
  await waitText('My likes · 0/3', memberPicks)
  await button('Like AMD', memberPicks).click()
  await waitText('My likes · 1/3', memberPicks)
  await waitText('Results appear once a stock receives at least three votes.', memberPicks)
  await button('Remove like for AMD', memberPicks).click()
  await waitText('My likes · 0/3', memberPicks)
  check('Community likes stay account-specific on a second member')
  await page.locator('header summary').tap()
  assert(await menuOpen())
  await page.locator('.strategy-card').tap()
  assert(!(await menuOpen()))
  check('Touch outside closes the account panel')
  await assertMobileFits()
  await button('Research →').first().click()
  await heading('Five-year financial comparison')
  await page
    .getByText(/Historical daily closes/)
    .first()
    .waitFor()
  await assertMobileFits()
  await nav('Trading log')
  await heading('Record an open position')
  assert.equal(await page.getByLabel(demoSymbol + ' closed position', { exact: true }).count(), 0)
  await assertMobileFits()
  for (const [section, title] of [
    ['Research', 'Company research'],
    ['User guide', 'User guide'],
    ['Support', 'Support'],
    ['Scanner', 'Opportunity scanner'],
  ]) {
    await nav(section)
    await heading(title)
    await assertMobileFits()
  }
  await button('Español').click()
  await heading('Buscador de oportunidades')
  await nav('Soporte')
  await heading('Soporte')
  const spanishLink = page.getByRole('link', { name: 'Enviar comentarios por WhatsApp' })
  const spanishDraft = new URL(await spanishLink.getAttribute('href')).searchParams.get('text')
  assert.match(spanishDraft, /Dispositivo y navegador:.*Comentarios:.*Mejora sugerida:/s)
  await assertMobileFits()
  await nav('Soporte')
  await page.goBack()
  await heading('Buscador de oportunidades')
  await page.goForward()
  await heading('Soporte')
  await page.goBack()
  await heading('Buscador de oportunidades')
  await nav('Aprende')
  await page.locator('#crypto-basics-open').click()
  await heading('Guía de criptomonedas')
  await page.getByText(/Cómo funciona el staking/).click()
  await page.getByText(/17,6 %/).waitFor()
  await assertMobileFits()
  await button('Volver a Aprende').click()
  await heading('La estrategia de Caroni Trading')
  await heading('La paciencia es parte de la estrategia')
  await waitText('+3,43%')
  await heading('¿Qué significa promediar a la baja?')
  await waitText('+5,56%')
  await page.getByText('¿Qué nos dice el gráfico?', { exact: false }).click()
  await page.getByText(/La media móvil exponencial de 21 sesiones/).waitFor()
  await page.getByText(/7,5%/).first().waitFor()
  await assertMobileFits()
  check('Bilingual Caroni playbook, single and split exits')
  await page.getByLabel('País de residencia').selectOption('Colombia')
  await page.getByText(/Acciones & Valores/).waitFor()
  await button('Calculadora de inversión').click()
  await button('Mis acciones').click()
  await page.getByLabel('Añadir el S&P 500').check()
  await page.getByLabel('Rentabilidad anual del S&P 500 (%)').fill('6,5')
  await button('20 años').click()
  await page.setViewportSize({ width: 320, height: 720 })
  await assertMobileFits()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByLabel('Mensual (USD)').fill('250')
  await waitText('20 años')
  await assertMobileFits()
  await nav('Caroni Trading')
  await waitText('No hay posiciones abiertas publicadas para esta cuenta.')
  await assertMobileFits()
  check('Spanish mobile calculator, country selector and board')
  await nav('Cripto')
  await heading('Resumen de criptomonedas')
  await page.getByRole('heading', { name: /BTC/ }).waitFor()
  await assertMobileFits()
  await nav('Buscador')
  await assertMobileFits()
  await page
    .getByRole('region', { name: 'Selecciones históricas de Caroni Trading para swing trading' })
    .waitFor()
  await page.evaluate(() => window.scrollTo(0, 900))
  const mobileDock = await page.locator('.section-tabs').boundingBox()
  assert(mobileDock.y >= 0 && mobileDock.y < 20, 'Mobile navigation stays in reach')
  await nav('Aprende')
  await heading('Aprende a invertir')
  await nav('Buscador')
  await page.setViewportSize({ width: 320, height: 720 })
  await assertMobileFits()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload()
  await heading('Buscador de oportunidades')
  await button('English').waitFor()
  assert.equal(await page.locator('html').getAttribute('lang'), 'es')
  await button('English').click()
  await button('Switch to light mode').click()
  await assertMobileFits()
  // Check a smaller phone viewport too, including a populated research report.
  await page.setViewportSize({ width: 320, height: 720 })
  await assertMobileFits()
  await button('Research →').first().click()
  await heading('Five-year financial comparison')
  await assertMobileFits()
  await control({ action: 'revoke', email: guest })
  await page.reload()
  await page
    .getByText(/active private beta invitation is required/i)
    .first()
    .waitFor()
  check(
    'Mobile invited signup, confirmation simulation, separate records, navigation, Spanish persistence and revocation',
  )

  assert.deepEqual(errors, [], 'Uncaught browser errors')
  assert.deepEqual(unexpected, [], 'Unexpected external network requests')
  console.log('Browser release checks:', checks.length, 'groups passed')
} catch (error) {
  console.error(error)
  if (page) {
    console.error('PAGE:', (await page.locator('body').innerText()).slice(0, 3200))
    await page
      .screenshot({ path: '/tmp/buy-the-deep-browser-failure.png', fullPage: true })
      .catch(() => {})
  }
  console.error('RECENT FIXTURE LOG:', log.slice(-3500))
  process.exitCode = 1
} finally {
  await browser?.close()
  server.kill()
}
