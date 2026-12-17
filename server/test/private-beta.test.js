import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createApp } from '../app.js'
import { createSupabaseAuth, AuthError } from '../lib/auth.js'
import { normalizeBetaPrivacy, readBetaPrivacy } from '../lib/beta.js'
import { testAccount, testAuth } from './auth-fixture.js'

const ownerId = '00000000-0000-4000-8000-000000000001'
const memberId = '00000000-0000-4000-8000-000000000002'
const otherId = '00000000-0000-4000-8000-000000000003'
const privacy = {
  controller: 'Example Owner',
  contact: 'contact@example.test',
  mailProvider: 'Example SMTP',
  reviewed: true,
}
const fixture = { ...testAuth, isBetaMember: async () => false, betaSignupReady: async () => true }

test('private beta requires stable owner identity, reviewed contact and membership checks; owner remains default', () => {
  const base = { demo: true, ownerId, auth: fixture, privacy, betaMode: 'invited' }
  assert.doesNotThrow(() => createApp(base))
  assert.throws(
    () => createApp({ ...base, ownerId: '', ownerEmail: testAccount.email }),
    /stable BETA_OWNER_ID/,
  )
  assert.throws(
    () => createApp({ ...base, privacy: { ...privacy, reviewed: false } }),
    /reviewed privacy/,
  )
  assert.throws(
    () => createApp({ ...base, privacy: { ...privacy, contact: 'not-an-email' } }),
    /reviewed privacy/,
  )
  assert.throws(() => createApp({ ...base, auth: testAuth }), /database invitation checks/)
  assert.throws(() => createApp({ ...base, betaMode: 'public' }), /owner or invited/)
  assert.doesNotThrow(() =>
    createApp({ demo: true, auth: testAuth, ownerEmail: testAccount.email }),
  )
  assert.deepEqual(normalizeBetaPrivacy(privacy), {
    controller: privacy.controller,
    contact: privacy.contact,
    mailProvider: privacy.mailProvider,
  })
  assert.equal(normalizeBetaPrivacy({ ...privacy, contact: 'a?subject=x@example.test' }), null)
  assert.equal(
    readBetaPrivacy({
      BETA_PRIVACY_CONTROLLER: privacy.controller,
      BETA_PRIVACY_EMAIL: privacy.contact,
      BETA_MAIL_PROVIDER: privacy.mailProvider,
    }),
    null,
  )
})

test('invited demo verifies access on every protected request and respects risk gate and revocation', async (t) => {
  let ready = false,
    member = true,
    accepted = false,
    unavailable = false,
    checked = 0
  const auth = {
    ...fixture,
    verify: async (header) => {
      if (header === 'Bearer owner')
        return { ...testAccount, id: ownerId, email: 'changed@example.test' }
      if (header === 'Bearer member')
        return {
          ...testAccount,
          id: memberId,
          email: 'member@example.test',
          riskDisclosure: accepted ? testAccount.riskDisclosure : null,
        }
      if (header === 'Bearer other') return { ...testAccount, id: otherId }
      throw new AuthError(401, 'AUTH_REQUIRED', 'Sign in.')
    },
    betaSignupReady: async () => {
      if (unavailable) throw new Error('RPC failed')
      return ready
    },
    isBetaMember: async (header) => {
      checked++
      if (unavailable)
        throw new AuthError(503, 'BETA_ACCESS_UNAVAILABLE', 'Beta access could not be verified.')
      return header === 'Bearer member' && member
    },
  }
  const unexpected = () => assert.fail('Live market provider must not be used')
  const app = createApp({
    demo: true,
    auth,
    ownerId,
    privacy,
    betaMode: 'invited',
    client: { quote: unexpected, research: unexpected },
  })
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const base = 'http://127.0.0.1:' + server.address().port
  const get = (path, who) =>
    fetch(base + path, { headers: who ? { Authorization: 'Bearer ' + who } : {} })
  const config = async () => (await get('/api/auth/config')).json()
  assert.equal((await config()).registrationEnabled, false)
  ready = true
  const publicConfig = await config()
  assert.equal(publicConfig.registrationEnabled, true)
  assert.equal(publicConfig.betaMode, 'invited')
  assert.deepEqual(publicConfig.privacy, normalizeBetaPrivacy(privacy))
  assert.ok(!JSON.stringify(publicConfig).includes(ownerId))
  assert.equal((await get('/api/quote?symbol=DEMO01')).status, 401)
  assert.equal((await get('/api/account', 'other')).status, 403)
  const owner = await get('/api/account', 'owner')
  assert.equal(owner.status, 200)
  assert.equal((await owner.json()).emailChangeEnabled, true)
  const account = await get('/api/account', 'member')
  assert.equal(account.status, 200)
  assert.equal((await account.json()).dataMode, 'demo')
  assert.equal((await get('/api/quote?symbol=DEMO01', 'member')).status, 403)
  accepted = true
  const quote = await get('/api/quote?symbol=DEMO01', 'member')
  assert.equal(quote.status, 200)
  assert.equal((await quote.json()).simulated, true)
  assert.equal((await get('/api/quote?symbol=AAPL', 'member')).status, 404)
  const before = checked
  member = false
  for (const path of [
    '/api/account',
    '/api/quote?symbol=DEMO01',
    '/api/history?symbol=DEMO01',
    '/api/analyse?symbol=DEMO01',
    '/api/scan',
  ]) {
    assert.equal((await get(path, 'member')).status, 403)
  }
  assert.equal(checked - before, 5)
  unavailable = true
  assert.equal((await config()).registrationEnabled, false)
  assert.equal((await get('/api/account', 'member')).status, 503)
  assert.equal((await get('/api/account', 'owner')).status, 200)
})

test('membership RPC uses caller bearer token and has no email/ID argument; readiness fails closed', async () => {
  let result = { data: true, error: null }
  const calls = []
  const auth = createSupabaseAuth({
    url: 'https://fixture.supabase.co',
    key: 'sb_publishable_fixture',
    clientFactory: (_url, _key, options) => ({
      rpc: async (...args) => {
        calls.push({ options, args })
        return result
      },
    }),
  })
  assert.equal(await auth.betaSignupReady(), true)
  assert.equal(await auth.isBetaMember('Bearer x.y.z'), true)
  assert.deepEqual(
    calls.map((c) => c.args),
    [['buy_beta_signup_ready'], ['buy_beta_has_access']],
  )
  assert.equal(calls[0].options.global, undefined)
  assert.equal(calls[1].options.global.headers.Authorization, 'Bearer x.y.z')
  result = { data: false, error: null }
  assert.equal(await auth.isBetaMember('Bearer x.y.z'), false)
  result = { data: 'true', error: null }
  assert.equal(await auth.betaSignupReady(), false)
  await assert.rejects(auth.isBetaMember('Bearer x.y.z'), { code: 'BETA_ACCESS_UNAVAILABLE' })
  result = { error: { message: 'confidential database detail' } }
  await assert.rejects(
    auth.isBetaMember('Bearer x.y.z'),
    (err) => err.code === 'BETA_ACCESS_UNAVAILABLE' && !err.message.includes('confidential'),
  )
})

test('migration has private invitation rows, atomic membership claim and caller-only RPC', () => {
  const sql = readFileSync(new URL('../../supabase/004_private_beta.sql', import.meta.url), 'utf8')
  assert.match(sql, /revoke all on schema buy_admin from public, anon, authenticated/i)
  assert.match(sql, /alter table buy_admin\.beta_invitations enable row level security/i)
  assert.match(sql, /revoke all on buy_admin\.beta_invitations from public, anon, authenticated/i)
  assert.match(sql, /claimed_by uuid unique references auth\.users\(id\) on delete cascade/i)
  assert.match(sql, /claimed_by is null and revoked_at is null and claim_before > now\(\)/i)
  assert.match(sql, /after insert on auth\.users for each row/i)
  assert.match(sql, /where i\.claimed_by = \(select auth\.uid\(\)\)/i)
  assert.match(sql, /i\.revoked_at is null\s+and u\.email_confirmed_at is not null/i)
  assert.match(sql, /grant execute on function public\.buy_beta_has_access\(\) to authenticated;/i)
  assert.match(sql, /t\.tgenabled in \('O','A'\)/)
  assert.doesNotMatch(
    sql,
    /grant (select|all|insert|update|delete) on buy_admin\.beta_invitations/i,
  )
})

test('mobile install manifest uses real correctly sized PNG artwork and standalone online mode', () => {
  const root = new URL('../../', import.meta.url)
  const manifest = JSON.parse(readFileSync(new URL('public/manifest.webmanifest', root), 'utf8'))
  assert.equal(manifest.display, 'standalone')
  assert.equal(manifest.scope, '/')
  assert.equal(manifest.start_url, '/')
  for (const icon of manifest.icons) {
    const png = readFileSync(new URL('public' + icon.src, root))
    const [width, height] = icon.sizes.split('x').map(Number)
    assert.equal(png.readUInt32BE(16), width)
    assert.equal(png.readUInt32BE(20), height)
  }
  assert.deepEqual(
    manifest.icons.map((i) => i.sizes),
    ['192x192', '512x512'],
  )
  const html = readFileSync(new URL('index.html', root), 'utf8')
  assert.match(html, /rel="manifest" href="\/manifest.webmanifest"/)
  assert.match(html, /rel="apple-touch-icon"/)
})
