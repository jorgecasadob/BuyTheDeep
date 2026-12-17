/**
 * Public support contact
 *
 * Constructs encoded mailto links for the company inbox. It never uses SMTP credentials or sends
 * email itself.
 */

// Public company inbox for support. Never use SMTP credentials here.
export const SUPPORT_EMAIL = 'caroni.financials@gmail.com'

export function supportMailto(subject, body = '') {
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Buy the Deep — ' + subject)}${body ? '&body=' + encodeURIComponent(body) : ''}`
}
