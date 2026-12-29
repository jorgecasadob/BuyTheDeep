import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { once } from 'node:events'
import {
  RISK_DISCLOSURE_VERSION,
  RISK_DISCLOSURE_SECTIONS,
  hasAcceptedRiskDisclosure,
  validRiskAcceptance,
} from '../../src/lib/risk-disclosure.js'
import { SEX_OPTIONS, normalizeSex, sexLabel } from '../../src/lib/sex.js'
import { registrationFields, profileFields, validatedEmail } from '../../src/lib/account.js'
import { createApp } from '../app.js'
import { createSupabaseAuth } from '../lib/auth.js'
import { testAccount, testAuth, testHeaders } from './auth-fixture.js'

const acceptedAt = '2026-12-16T12:00:00Z'
const pending = { version: RISK_DISCLOSURE_VERSION, acceptedAt: null }
const accepted = { version: RISK_DISCLOSURE_VERSION, acceptedAt }
const payload = { version: RISK_DISCLOSURE_VERSION, accepted: true, accountId: testAccount.id }

test('risk acknowledgement is explicit, current, versioned and account-bound', () => {
  assert.equal(hasAcceptedRiskDisclosure(accepted), true)
  for (const record of [
    null,
    pending,
    { version: 'old', acceptedAt },
    { version: RISK_DISCLOSURE_VERSION, acceptedAt: 'invalid' },
  ])
    assert.equal(hasAcceptedRiskDisclosure(record), false)
  assert.equal(validRiskAcceptance(payload, testAccount.id), true)
  for (const fields of [
    { accepted: false },
    { accepted: 'true' },
    { version: 'old' },
    { accountId: 'other-user' },
  ])
    assert.equal(validRiskAcceptance({ ...payload, ...fields }, testAccount.id), false)
  const wording = RISK_DISCLOSURE_SECTIONS.flat().join(' ')
  assert.match(wording, /some or all of your invested capital/)
  assert.match(wording, /do not promise a profit/)
  assert.match(wording, /mandatory legal or consumer rights/)
})

test('all market endpoints fail closed before acknowledgement; valid acknowledgement unlocks research', async (t) => {
  let disclosure = pending,
    writes = 0,
    providerCalls = 0
  const auth = {
    ...testAuth,
    verify: async (h) => ({ ...(await testAuth.verify(h)), riskDisclosure: disclosure }),
    acceptRiskDisclosure: async (_header, account) => {
      assert.equal(account.id, testAccount.id)
      writes++
      disclosure = accepted
      return accepted
    },
  }
  const client = {
    configured: true,
    quote: async () => {
      providerCalls++
      return { symbol: 'AAPL' }
    },
  }
  const server = createApp({ client, auth }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const base = 'http://127.0.0.1:' + server.address().port
  const get = (path) => fetch(base + path, { headers: testHeaders })
  const submit = (body, headers = testHeaders) =>
    fetch(base + '/api/account/risk-disclosure', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  assert.deepEqual((await (await get('/api/account')).json()).riskDisclosure, pending)
  for (const path of [
    '/api/status',
    '/api/scan',
    '/api/quote?symbol=AAPL',
    '/api/history?symbol=AAPL',
    '/api/analyse?symbol=AAPL',
  ]) {
    const result = await get(path)
    assert.equal(result.status, 403)
    assert.equal((await result.json()).code, 'RISK_ACCEPTANCE_REQUIRED')
  }
  assert.equal(
    (await fetch(base + '/api/scan', { method: 'POST', headers: testHeaders })).status,
    403,
  )
  assert.equal(providerCalls, 0)
  assert.equal((await submit(payload, {})).status, 401)
  for (const fields of [{ accepted: false }, { version: 'old' }, { accountId: 'wrong-account' }])
    assert.equal((await submit({ ...payload, ...fields })).status, 400)
  assert.equal(writes, 0)
  const result = await submit(payload)
  assert.equal(result.status, 200)
  assert.deepEqual((await result.json()).riskDisclosure, accepted)
  assert.equal(writes, 1)
  assert.equal((await get('/api/quote?symbol=AAPL')).status, 200)
  assert.equal(providerCalls, 1)
})

test('acceptance persists in own DB row, is never backdated or rewritten, and a missing update is not cached', async () => {
  const uid = 'u1'
  let stored = null,
    inserts = 0,
    checks = 0
  const table = 'risk_disclaimer_acceptances'
  const token =
    'a.' +
    Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 60 })).toString('base64url') +
    '.c'
  const header = 'Bearer ' + token
  const clientFactory = () => ({
    auth: {
      getUser: async () => {
        checks++
        return {
          data: { user: { id: uid, email: 'test@example.test', email_confirmed_at: acceptedAt } },
          error: null,
        }
      },
    },
    from: (name) => {
      if (name === 'profiles')
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: uid,
                  age: 30,
                  first_name: 'Test',
                  last_name: 'User',
                  username: 'tester',
                  country_code: 'ES',
                  sex: 'male',
                },
                error: null,
              }),
            }),
          }),
        }
      assert.equal(name, table)
      return {
        select: (fields) => {
          assert.equal(fields, 'version,accepted_at')
          return {
            eq: (col, id) => {
              assert.equal(col, 'user_id')
              assert.equal(id, uid)
              return {
                eq: (versionCol, version) => {
                  assert.equal(versionCol, 'version')
                  assert.equal(version, RISK_DISCLOSURE_VERSION)
                  return { maybeSingle: async () => ({ data: stored, error: null }) }
                },
              }
            },
          }
        },
        insert: async (fields) => {
          assert.deepEqual(fields, { version: RISK_DISCLOSURE_VERSION })
          inserts++
          stored = { version: RISK_DISCLOSURE_VERSION, accepted_at: acceptedAt }
          return { error: null }
        },
      }
    },
  })
  const auth = createSupabaseAuth({
    url: 'https://fixture.supabase.co',
    key: 'sb_publishable_fixture',
    clientFactory,
  })
  const account = await auth.verify(header)
  assert.deepEqual(account.riskDisclosure, pending)
  assert.equal(account.sex, 'male')
  assert.deepEqual((await auth.verify(header)).riskDisclosure, pending)
  assert.equal(checks, 2)
  assert.deepEqual(await auth.acceptRiskDisclosure(header, account), accepted)
  assert.deepEqual((await auth.verify(header)).riskDisclosure, accepted)
  assert.deepEqual(await auth.acceptRiskDisclosure(header, account), accepted)
  assert.equal(inserts, 1)
  assert.deepEqual((await auth.verify(header)).riskDisclosure, accepted)
  assert.equal(checks, 3)
})

test('missing acceptance migration fails closed with a safe error', async () => {
  const header =
    'Bearer a.' +
    Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 60 })).toString('base64url') +
    '.c'
  const auth = createSupabaseAuth({
    url: 'https://fixture.supabase.co',
    key: 'sb_publishable_fixture',
    clientFactory: () => ({
      auth: {
        getUser: async () => ({
          data: { user: { id: 'u', email: 'u@example.test', email_confirmed_at: acceptedAt } },
          error: null,
        }),
      },
      from: (name) => ({
        select: () => ({
          eq: () =>
            name === 'profiles'
              ? { maybeSingle: async () => ({ data: { id: 'u', age: 25 }, error: null }) }
              : {
                  eq: () => ({
                    maybeSingle: async () => ({
                      error: { code: 'PGRST205', message: 'private details' },
                    }),
                  }),
                },
        }),
      }),
    }),
  })
  await assert.rejects(
    auth.verify(header),
    (e) => e.code === 'RISK_DISCLOSURE_UNAVAILABLE' && !e.message.includes('private details'),
  )
})

test('registration records only Male or Female when supplied, with no inferred value for missing responses', () => {
  assert.deepEqual(
    SEX_OPTIONS.map((x) => x.value),
    ['male', 'female'],
  )
  const base = {
    firstName: 'Test',
    lastName: 'User',
    username: 'test123',
    age: '30',
    countryCode: 'ES',
    email: 'test@example.test',
    password: 'unique test password',
    passwordConfirm: 'unique test password',
  }
  for (const value of ['male', 'female'])
    assert.equal(registrationFields({ ...base, sex: value }).metadata.sex, value)
  assert.ok(!('sex' in registrationFields(base).metadata))
  assert.ok(!('sex' in registrationFields({ ...base, sex: '' }).metadata))
  assert.equal(normalizeSex(''), null)
  assert.equal(sexLabel(null), 'Not provided')
  for (const value of ['other', 'unknown', 'MALE', true])
    assert.throws(() => registrationFields({ ...base, sex: value }))
})

test('migration has immutable own-account acknowledgements and internal-only demographic counts', () => {
  const sql = readFileSync(
    new URL('../../supabase/003_risk_disclosure_and_sex.sql', import.meta.url),
    'utf8',
  )
  assert.match(sql, /primary key \(user_id, version\)/i)
  assert.match(sql, /default auth.uid\(\)/i)
  assert.match(sql, /accepted_at timestamptz not null default now\(\)/i)
  assert.match(sql, /risk_disclaimer_acceptances enable row level security/i)
  assert.match(
    sql,
    /grant insert \(version\) on public.risk_disclaimer_acceptances to authenticated/i,
  )
  assert.match(sql, /for select to authenticated using \(\(select auth.uid\(\)\) = user_id\)/i)
  assert.ok(sql.includes("version = '" + RISK_DISCLOSURE_VERSION + "'"))
  assert.doesNotMatch(sql, /grant (?:update|delete).*on public.risk_disclaimer_acceptances/i)
  assert.match(sql, /check \(sex in \('male', 'female'\)\)/i)
  assert.match(sql, /grant update \(sex\) on public.profiles to authenticated/i)
  assert.match(sql, /revoke all on buy_admin.audience_by_sex from public, anon, authenticated/i)
  assert.doesNotMatch(sql, /drop table|delete from public.profiles/i)
})

test('profile update validation allows only editable fields; rejects underage users and invalid optional categories', () => {
  const base = {
    firstName: ' Test ',
    lastName: ' Person ',
    username: ' NEW_NAME ',
    age: '41',
    countryCode: 'ES',
    sex: 'male',
    id: 'forged',
    email: 'forged@example.test',
    created_at: 'forged',
  }
  assert.deepEqual(profileFields(base), {
    first_name: 'Test',
    last_name: 'Person',
    username: 'new_name',
    age: 41,
    country_code: 'ES',
    sex: 'male',
  })
  assert.equal(profileFields({ ...base, sex: '' }).sex, null)
  for (const override of [
    { age: '17' },
    { sex: 'unknown' },
    { countryCode: 'XX' },
    { username: 'bad/name' },
  ])
    assert.throws(() => profileFields({ ...base, ...override }))
  assert.throws(() => validatedEmail('not an email'))
  assert.equal(validatedEmail(' next@example.test '), 'next@example.test')
})

test('hosted account ID survives email changes; an old owner email cannot confer access', async (t) => {
  const id = '00000000-0000-4000-8000-000000000001'
  const other = '00000000-0000-4000-8000-000000000002'
  const auth = {
    ...testAuth,
    verify: async (header) =>
      header === 'Bearer changed'
        ? { ...testAccount, id, email: 'new@example.test' }
        : { ...testAccount, id: other },
  }
  const server = createApp({ auth, demo: true, ownerId: id, ownerEmail: testAccount.email }).listen(
    0,
    '127.0.0.1',
  )
  await once(server, 'listening')
  t.after(() => server.close())
  const base = 'http://127.0.0.1:' + server.address().port
  const good = await fetch(base + '/api/account', { headers: { Authorization: 'Bearer changed' } })
  assert.equal(good.status, 200)
  assert.equal((await good.json()).emailChangeEnabled, true)
  const denied = await fetch(base + '/api/account', { headers: testHeaders })
  assert.equal(denied.status, 403)
  assert.throws(
    () => createApp({ auth, demo: true, ownerId: 'invalid', ownerEmail: testAccount.email }),
    /BETA_OWNER_ID/,
  )
})
