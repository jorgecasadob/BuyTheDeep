import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createSupabaseAuth, readAuthConfig } from '../lib/auth.js'
import { createApp } from '../app.js'
import { testAuth, testAccount, testHeaders } from './auth-fixture.js'
import { RISK_DISCLOSURE_VERSION } from '../../src/lib/risk-disclosure.js'
import { registrationFields, authMessage, recoveryRedirect } from '../../src/lib/account.js'

const url = 'https://fixture.supabase.co',
  key = 'sb_publishable_fixture'
const valid = {
  firstName: 'George',
  lastName: 'Casado',
  username: 'George_01',
  age: '40',
  countryCode: 'es',
  email: 'george@example.test',
  password: 'unique test password',
  passwordConfirm: 'unique test password',
}
const token = (expires) =>
  'a.' + Buffer.from(JSON.stringify({ exp: expires / 1000 })).toString('base64url') + '.c'
function mockClient({
  user = { id: 'u1', email: 'user@example.test', email_confirmed_at: '2026-01-01' },
  profile = {
    id: 'u1',
    first_name: 'Test',
    last_name: 'User',
    age: 25,
    username: 'tester',
    country_code: 'IT',
    sex: 'female',
  },
  error = null,
  onVerify = () => {},
} = {}) {
  return () => ({
    auth: {
      getUser: async () => {
        onVerify()
        return { data: { user }, error }
      },
    },
    from: (table) => ({
      select: () => ({
        eq: () =>
          table === 'profiles'
            ? { maybeSingle: async () => ({ data: profile, error: null }) }
            : {
                eq: () => ({
                  maybeSingle: async () => ({
                    data: { version: RISK_DISCLOSURE_VERSION, accepted_at: '2026-12-16T10:00:00Z' },
                    error: null,
                  }),
                }),
              },
      }),
    }),
  })
}

describe('Account registration', () => {
  it('normalises registration fields and leaves password out of the profile metadata', () => {
    const result = registrationFields(valid)
    assert.equal(result.email, valid.email)
    assert.deepEqual(result.metadata, {
      first_name: 'George',
      last_name: 'Casado',
      username: 'george_01',
      age: 40,
      country_code: 'ES',
    })
    assert.equal(result.password, valid.password)
    assert.ok(!JSON.stringify(result.metadata).includes(valid.password))
  })
  it('requires an exact confirmation without sending it to Auth', () => {
    for (const passwordConfirm of [
      undefined,
      '',
      valid.password + ' ',
      valid.password.toUpperCase(),
    ])
      assert.throws(
        () => registrationFields({ ...valid, passwordConfirm }),
        /passwords do not match/,
      )
    assert.ok(!('passwordConfirm' in registrationFields(valid)))
  })
  it('rejects underage, invalid usernames, empty names, invalid email and weak passwords', () => {
    for (const override of [
      { age: 17 },
      { age: '18.5' },
      { username: 'bad/name' },
      { firstName: ' ' },
      { email: 'bad' },
      { password: '12345678' },
      { countryCode: '' },
      { countryCode: 'XX' },
    ])
      assert.throws(() => registrationFields({ ...valid, ...override }))
  })
  it('recognises recovery links without mistaking signup links or leaking error descriptions', () => {
    assert.deepEqual(
      recoveryRedirect({ hash: '#type=recovery&access_token=fixture', search: '' }),
      { token: 'fixture', error: '' },
    )
    assert.deepEqual(recoveryRedirect({ hash: '#type=signup&access_token=fixture', search: '' }), {
      token: null,
      error: '',
    })
    const expired = recoveryRedirect({
      hash: '#error_code=otp_expired&error_description=private-data',
      search: '',
    })
    assert.equal(expired.token, null)
    assert.match(expired.error, /expired/)
    assert.ok(!expired.error.includes('private-data'))
  })
  it('never displays raw Supabase errors', () => {
    assert.ok(!authMessage({ message: 'fixture-secret' }, 'register').includes('fixture-secret'))
    assert.match(authMessage({ code: 'email_address_not_authorized' }, 'register'), /restricted/)
  })
})

describe('Supabase authentication guard', () => {
  it('only accepts hosted HTTPS URLs and publishable keys, not secrets', () => {
    assert.deepEqual(readAuthConfig({ url, key }), { url, key })
    assert.equal(readAuthConfig({ url, key: 'sb_secret_fixture' }), null)
    assert.equal(readAuthConfig({ url: 'http://fixture.supabase.co', key }), null)
    assert.equal(readAuthConfig({ url: 'https://fixture.supabase.co.evil.example', key }), null)
  })
  it('fails closed when no project is configured', async () => {
    const auth = createSupabaseAuth({ url: '', key: '' })
    assert.deepEqual(auth.publicConfig, { configured: false })
    await assert.rejects(auth.verify('Bearer invalid'), { code: 'AUTH_NOT_CONFIGURED' })
  })
  it('uses the verified Supabase identity and own profile; caches only up to the signed expiry', async () => {
    let now = Date.parse('2026-12-16T12:00Z'),
      calls = 0
    const auth = createSupabaseAuth({
      url,
      key,
      now: () => now,
      clientFactory: mockClient({ onVerify: () => calls++ }),
    })
    const header = 'Bearer ' + token(now + 5000)
    const account = await auth.verify(header)
    assert.equal(account.username, 'tester')
    assert.equal(account.countryCode, 'IT')
    assert.equal(account.sex, 'female')
    assert.equal(account.riskDisclosure.version, RISK_DISCLOSURE_VERSION)
    assert.equal(account.email, 'user@example.test')
    assert.deepEqual(await auth.verify(header), account)
    assert.equal(calls, 1)
    now += 6000
    await assert.rejects(auth.verify(header), { code: 'AUTH_INVALID' })
    assert.equal(calls, 2)
  })
  it('preserves legacy accounts without a country', async () => {
    const auth = createSupabaseAuth({
      url,
      key,
      clientFactory: mockClient({
        profile: {
          id: 'u1',
          first_name: 'Test',
          last_name: 'User',
          age: 25,
          username: 'tester',
          country_code: null,
        },
      }),
    })
    const account = await auth.verify('Bearer ' + token(Date.now() + 60_000))
    assert.equal(account.countryCode, null)
    assert.equal(account.sex, null)
  })
  it('denies invalid tokens, missing profiles, mismatched profiles and unverified emails', async () => {
    const header = 'Bearer ' + token(Date.now() + 60_000)
    for (const options of [
      { error: { status: 401, message: 'secret fixture' } },
      { user: { id: 'u1', email: 'user@example.test' } },
      { profile: null },
      { profile: { id: 'u2', age: 25 } },
    ]) {
      const auth = createSupabaseAuth({ url, key, clientFactory: mockClient(options) })
      await assert.rejects(
        auth.verify(header),
        (error) => [401, 403].includes(error.status) && !error.message.includes('secret fixture'),
      )
    }
    await assert.rejects(
      createSupabaseAuth({ url, key, clientFactory: mockClient() }).verify(undefined),
      { code: 'AUTH_REQUIRED' },
    )
  })
  it('protects EVERY market endpoint before any provider call, and only returns own account to signed-in callers', async () => {
    let calls = 0
    const client = {
      configured: true,
      quote: async () => {
        calls++
        return {}
      },
      scanQuote: async () => {
        calls++
        return {}
      },
      priceHistory: async () => {
        calls++
        return {}
      },
      research: async () => {
        calls++
        return {}
      },
    }
    const server = createApp({ client, auth: testAuth }).listen(0, '127.0.0.1')
    try {
      await new Promise((resolve) => server.once('listening', resolve))
      const base = 'http://127.0.0.1:' + server.address().port
      const config = await (await fetch(base + '/api/auth/config')).json()
      assert.equal(config.publishableKey, 'sb_publishable_fixture')
      for (const path of [
        '/api/account',
        '/api/status',
        '/api/scan',
        '/api/quote?symbol=AAPL',
        '/api/history?symbol=AAPL',
        '/api/analyse?symbol=AAPL',
      ]) {
        assert.equal((await fetch(base + path)).status, 401)
      }
      assert.equal((await fetch(base + '/api/scan', { method: 'POST' })).status, 401)
      assert.equal(calls, 0)
      assert.deepEqual(
        await (await fetch(base + '/api/account', { headers: testHeaders })).json(),
        testAccount,
      )
      assert.equal(
        (await fetch(base + '/api/quote?symbol=AAPL', { headers: testHeaders })).status,
        200,
      )
      assert.equal(calls, 1)
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
  })
})
