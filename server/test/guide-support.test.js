import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { betaRequest, SUPPORT_EMAIL, supportMailto } from '../../src/lib/support.js'
import { translate } from '../../src/lib/i18n.js'

const read = (file) => readFileSync(new URL('../../' + file, import.meta.url), 'utf8')

test('support links open addressed email drafts with localised subjects and safe encoded text', () => {
  assert.equal(SUPPORT_EMAIL, 'caroni.financials@gmail.com')
  for (const lang of ['en', 'es'])
    for (const subject of ['Account help', 'Bug report', 'Suggestion or feedback']) {
      const body = 'Details & question?\nBcc: not-a-header@example.test'
      const url = new URL(supportMailto(translate(lang, subject), body))
      assert.equal(url.protocol, 'mailto:')
      assert.equal(url.pathname, SUPPORT_EMAIL)
      assert.deepEqual([...url.searchParams.keys()], ['subject', 'body'])
      assert.equal(url.searchParams.get('subject'), 'Buy the Deep — ' + translate(lang, subject))
      assert.equal(url.searchParams.get('body'), body)
    }
  assert.doesNotMatch(supportMailto('Account help'), /&body=/)
})

test('guide and support are independent sections, with shortcuts to the existing views and pre-login support', () => {
  const app = read('src/App.jsx'),
    guide = read('src/components/Guide.jsx'),
    support = read('src/components/Support.jsx'),
    auth = read('src/components/AuthGate.jsx')
  assert.match(app, /\['guide',\s*t\(['"]User guide['"]\)\]/)
  assert.match(app, /\['support',\s*t\(['"]Support['"]\)\]/)
  assert.match(
    app,
    /activeTab\s*===\s*'guide'\s*&&[\s\S]*?<Guide\s+demo=\{demo\}\s+onNavigate=\{switchTab\}\s*\/>/,
  )
  assert.match(
    app,
    /activeTab\s*===\s*'support'\s*&&[\s\S]*?<Support\s+onNavigate=\{switchTab\}\s+whatsappNumber=\{account\.whatsappNumber\}\s*\/>/,
  )
  for (const target of ['scanner', 'research', 'log'])
    assert.ok(guide.includes(`onNavigate('${target}')`))
  assert.match(support, /onNavigate\('guide'\)/)
  assert.match(auth, /<SupportLink\s*\/>/)
  assert.doesNotMatch(guide + support, /\b(fetch|apiFetch|sendMail)\(/)
  assert.match(support, /never send passwords, verification codes, API keys/)
  assert.match(guide, /no known failed mandatory checks/)
  assert.match(guide, /not a buy signal, a probability of success or a forecast/)
  assert.doesNotMatch(guide, /A swing-trading mindset|Playbook|onNavigate\('learn'\)/)
  assert.match(read('src/components/Learn.jsx'), /not encourage CFDs or any form of leverage/)
})

test('Beta requests verify profile and acknowledgements and never include credentials', () => {
  const form = {
    firstName: 'Sam',
    lastName: 'Test',
    email: 'sam@example.test',
    username: 'sam_test',
    countryCode: 'ES',
    age: 25,
    password: 'PRIVATE_VALUE',
    access_token: 'PRIVATE_TOKEN',
  }
  const checked = { policies: true, agreement: true, risk: true }
  const compose = (details, checks) => betaRequest(details, checks, (s) => s, 'en-US')
  for (const key of Object.keys(checked))
    assert.throws(() => compose(form, { ...checked, [key]: false }))
  for (const invalid of [
    { age: 17 },
    { email: 'bad' },
    { countryCode: 'XX' },
    { firstName: ' ' },
    { lastName: '' },
    { username: '!' },
  ])
    assert.throws(() => compose({ ...form, ...invalid }, checked))
  const body = compose(form, checked)
  assert(!body.includes('PRIVATE_'))
  assert(!body.includes('Sex:'))
  assert(body.includes('sam@example.test'))
})
