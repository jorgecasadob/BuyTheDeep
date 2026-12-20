import { profileFields, validatedEmail } from './account.js'
import { versions } from './signup.js'
import { sexLabel } from './sex.js'

/**
 * Public support contact
 *
 * Constructs encoded mailto links for the company inbox. It never uses SMTP credentials or sends
 * email itself.
 */

// Public company inbox for support. Never use SMTP credentials here.
export const SUPPORT_EMAIL = 'caroni.financials@gmail.com'

export const INSTAGRAM_HANDLE = '@caroni_trading'
export const INSTAGRAM_URL = 'https://www.instagram.com/caroni_trading/'
export const X_HANDLE = '@CaroniTrading'
export const X_URL = 'https://x.com/CaroniTrading'

export function supportMailto(subject, body = '') {
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Buy the Deep — ' + subject)}${body ? '&body=' + encodeURIComponent(body) : ''}`
}

// Allowlist only the fields applicants review. No credentials or automatic delivery.
export function betaRequest(form, checked, t, locale) {
  if (!Object.keys(versions).every((key) => checked?.[key] === true))
    throw new Error('Open and acknowledge all three documents')
  const profile = profileFields(form)
  const email = validatedEmail(form.email)
  const region = new Intl.DisplayNames([locale], { type: 'region' }).of(profile.country_code)
  const clean = (value) => value.replace(/[\r\n]+/g, ' ')
  return [
    t('I would like to join the Buy the Deep private beta.'),
    '',
    t('First name') + ': ' + clean(profile.first_name),
    t('Last name') + ': ' + clean(profile.last_name),
    t('Username') + ': ' + profile.username,
    t('Email address') + ': ' + email,
    t('Age') + ': ' + profile.age,
    t('Country of residence') + ': ' + region,
    ...(profile.sex ? [t('Sex') + ': ' + t(sexLabel(profile.sex))] : []),
    '',
    t('I have read the policies and privacy notice.') + ' (v' + versions.policies + ')',
    t('I am at least 18 and accept the user agreement.') + ' (v' + versions.agreement + ')',
    t('I acknowledge the investment risk disclaimer.') + ' (v' + versions.risk + ')',
  ].join('\r\n')
}
