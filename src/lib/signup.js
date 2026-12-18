/** Version changes must match the database trigger and the released document text. */
import { RISK_DISCLOSURE_VERSION } from './risk-disclosure.js'
export const versions = Object.freeze({
  policies: '2026-12-18.1',
  agreement: '2026-12-18.1',
  risk: RISK_DISCLOSURE_VERSION,
})
