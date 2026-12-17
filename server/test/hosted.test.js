import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { createHostedApp } from '../lib/hosted.js'
import { createApp } from '../app.js'
import { createDemoClient, DEMO_SOURCE, DEMO_UNIVERSE } from '../lib/demo.js'
import { testHeaders, testAuth, testAccount } from './auth-fixture.js'

test('demo provider uses deterministic fictional data, matching quote and history', async () => {
  const client = createDemoClient()
  assert.equal(DEMO_UNIVERSE.length, 24)
  const quote = await client.quote('DEMO01')
  const history = await client.priceHistory('demo01')
  assert.equal(quote.source, DEMO_SOURCE)
  assert.equal(quote.simulated, true)
  assert.equal(history.simulated, true)
  assert.equal(history.points.at(-1).price, quote.price)
  assert.ok(history.points.length > 5000)
  assert.ok(quote.yearHigh > quote.price && quote.yearLow <= quote.price)
  assert.equal((await client.research('DEMO01')).data.income.length, 5)
  await assert.rejects(client.quote('AAPL'), { code: 'DEMO_SYMBOL_ONLY' })
})

test('hosted preview fails closed without an owner email or configured auth', () => {
  assert.throws(() => createApp({ demo: true, auth: testAuth }), /BETA_OWNER_EMAIL/)
  assert.throws(
    () =>
      createApp({
        demo: true,
        auth: { publicConfig: { configured: false } },
        ownerEmail: testAccount.email,
      }),
    /BETA_OWNER_EMAIL/,
  )
})

test('hosted demo overrides a supplied market-data client and ignores live persisted cache', async (t) => {
  const unexpected = () => assert.fail('Live client or persistence called in demo')
  const app = createApp({
    demo: true,
    auth: testAuth,
    ownerEmail: testAccount.email,
    client: { quote: unexpected, research: unexpected, scanQuote: unexpected },
    scanStore: { read: unexpected, write: unexpected },
    budget: { status: unexpected },
  })
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const base = 'http://127.0.0.1:' + server.address().port
  const get = async (path) => (await fetch(base + path, { headers: testHeaders })).json()
  const report = await get('/api/analyse?symbol=DEMO01')
  assert.equal(report.quote.source, DEMO_SOURCE)
  assert.equal(report.financials.length, 5)
  assert.equal(report.score.state, 'incomplete')
  assert.ok(Number.isFinite(report.metrics.ema21))
  const start = await fetch(base + '/api/scan', { method: 'POST', headers: testHeaders })
  assert.equal(start.status, 200)
  let scan
  for (let i = 0; i < 80; i++) {
    scan = await get('/api/scan')
    if (scan.stage === 'complete') break
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  assert.equal(scan.stage, 'complete')
  assert.equal(scan.completedQuotes, 24)
  assert.equal(scan.budget, null)
  assert.ok(scan.rows.filter((row) => row.analysis?.score.state === 'incomplete').length >= 10)
  assert.ok(scan.rows.every((row) => !row.quote || row.quote.simulated))
})

test('production serves only built files, protects all data and restricts access to owner', async (t) => {
  const dist = mkdtempSync(join(tmpdir(), 'buy-dist-'))
  mkdirSync(join(dist, 'assets'))
  writeFileSync(
    join(dist, 'index.html'),
    '<!doctype html><title>Buy the Deep</title><div id="root"></div>',
  )
  writeFileSync(join(dist, 'assets', 'app.js'), 'console.log("app")')
  const otherHeaders = { Authorization: 'Bearer other-fixture' }
  const auth = {
    ...testAuth,
    verify: async (header) =>
      header === otherHeaders.Authorization
        ? { ...testAccount, email: 'other@example.test' }
        : testAuth.verify(header),
  }
  const app = createHostedApp({ auth, ownerEmail: testAccount.email.toUpperCase(), dist })
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.close()
    rmSync(dist, { recursive: true, force: true })
  })
  const base = 'http://127.0.0.1:' + server.address().port
  const root = await fetch(base + '/')
  assert.equal(root.status, 200)
  assert.match(await root.text(), /Buy the Deep/)
  assert.match(root.headers.get('content-security-policy'), /frame-ancestors 'none'/)
  assert.equal(root.headers.get('cache-control'), 'no-store')
  assert.equal(await (await fetch(base + '/healthz')).text(), 'ok')
  assert.equal((await fetch(base + '/assets/app.js')).status, 200)
  assert.equal((await fetch(base + '/server/.env')).status, 404)
  const publicConfig = await (await fetch(base + '/api/auth/config')).json()
  assert.equal(publicConfig.registrationEnabled, false)
  assert.ok(!JSON.stringify(publicConfig).includes(testAccount.email))
  for (const path of [
    '/api/account',
    '/api/quote?symbol=DEMO01',
    '/api/history?symbol=DEMO01',
    '/api/analyse?symbol=DEMO01',
    '/api/scan',
  ]) {
    assert.equal((await fetch(base + path)).status, 401)
    assert.equal((await fetch(base + path, { headers: otherHeaders })).status, 403)
  }
  const account = await (await fetch(base + '/api/account', { headers: testHeaders })).json()
  assert.equal(account.dataMode, 'demo')
  assert.equal((await fetch(base + '/api/quote?symbol=AAPL', { headers: testHeaders })).status, 404)
  const noRoute = await fetch(base + '/api/missing', { headers: testHeaders })
  assert.equal(noRoute.status, 404)
  assert.equal((await noRoute.json()).code, 'NOT_FOUND')
})
