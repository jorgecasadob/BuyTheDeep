/** Public registration cannot use draft or stale document versions. */
import { RISK_DISCLOSURE_VERSION } from './risk-disclosure.js'

// Replace null with the exact approved privacy/agreement/risk version set ONLY
// after George/counsel approve the corresponding bilingual documents.
// A configured backend/database alone cannot enable the signup form.
// STAGING QA fixture only. Never merge or use these versions in production.
export const PUBLIC_SIGNUP_RELEASE = Object.freeze({
  policies: '2027-01-02.99',
  agreement: '2027-01-02.99',
  risk: RISK_DISCLOSURE_VERSION,
})

const versionPattern = /^20\d{2}-\d{2}-\d{2}\.[1-9]\d*$/
export function resolvePublicSignup(server, release = PUBLIC_SIGNUP_RELEASE) {
  if (!server || !release || typeof server !== 'object' || typeof release !== 'object') return null
  const keys = ['policies', 'agreement', 'risk']
  if (Object.keys(server).length !== keys.length || Object.keys(release).length !== keys.length)
    return null
  if (
    !keys.every(
      (key) =>
        typeof release[key] === 'string' &&
        versionPattern.test(release[key]) &&
        server[key] === release[key],
    ) ||
    release.policies === '2026-12-21.1' ||
    release.agreement === '2026-12-18.1' ||
    release.risk !== RISK_DISCLOSURE_VERSION
  )
    return null
  return Object.freeze(Object.fromEntries(keys.map((key) => [key, release[key]])))
}

export function publicSignupMetadata(approvedDocuments) {
  return { public_signup: 'v1', acknowledgements: approvedDocuments }
}
