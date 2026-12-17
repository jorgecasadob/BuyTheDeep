import { AuthError } from '../lib/auth.js'
import { RISK_DISCLOSURE_VERSION } from '../../src/lib/risk-disclosure.js'
export const testAccount = {
  id: 'fixture-account',
  email: 'fixture@example.test',
  firstName: 'Test',
  lastName: 'User',
  age: 30,
  username: 'test_user',
  sex: null,
  riskDisclosure: { version: RISK_DISCLOSURE_VERSION, acceptedAt: '2026-12-16T12:00:00Z' },
}
export const testHeaders = { Authorization: 'Bearer fixture-test-only' }
export const testAuth = {
  publicConfig: {
    configured: true,
    url: 'https://fixture.supabase.co',
    publishableKey: 'sb_publishable_fixture',
  },
  acceptRiskDisclosure: async () => testAccount.riskDisclosure,
  verify: async (header) => {
    if (header !== testHeaders.Authorization) throw new AuthError(401, 'AUTH_REQUIRED', 'Sign in.')
    return testAccount
  },
}
