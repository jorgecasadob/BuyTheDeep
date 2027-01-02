import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolvePublicSignup, publicSignupMetadata } from '../../src/lib/public-signup.js'

const fixture = { policies: '2027-01-02.99', agreement: '2027-01-02.99', risk: '2026-12-16.1' }
test('public enrollment stays closed until both client release and DB versions match', () => {
  assert.equal(resolvePublicSignup(fixture), null)
  assert.equal(resolvePublicSignup(null, fixture), null)
  assert.equal(resolvePublicSignup({ ...fixture, risk: '2027-01-02.1' }, fixture), null)
  assert.equal(resolvePublicSignup({ ...fixture, policies: '2026-12-21.1' }, fixture), null)
  assert.equal(resolvePublicSignup({ ...fixture, surprise: true }, fixture), null)
  const legacy = { policies: '2026-12-21.1', agreement: '2026-12-18.1', risk: fixture.risk }
  assert.equal(resolvePublicSignup(legacy, legacy), null)
  const match = resolvePublicSignup(fixture, fixture)
  assert.deepEqual(match, fixture)
  assert(Object.isFrozen(match))
  assert.deepEqual(publicSignupMetadata(match), { public_signup: 'v1', acknowledgements: fixture })
})
