/**
 * Account validation and auth messages
 *
 * Validates registration/profile fields, normalises user input, maps authentication errors safely
 * and recognises recovery links without exposing tokens.
 */

import { isCountryCode } from './countries.js'
import { normalizeSex } from './sex.js'
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export function profileFields(form, { countryRequired = true } = {}) {
  const firstName = String(form.firstName ?? '').trim()
  const lastName = String(form.lastName ?? '').trim()
  const username = String(form.username ?? '')
    .trim()
    .toLowerCase()
  const age = Number(form.age)
  const countryCode = String(form.countryCode ?? '')
    .trim()
    .toUpperCase()
  const sex = normalizeSex(form.sex)
  if (!firstName || !lastName || [...firstName].length > 60 || [...lastName].length > 60)
    throw new Error('Enter your first and last names (up to 60 characters each).')
  if (!Number.isInteger(age) || age < 18 || age > 120)
    throw new Error('The beta is for adults. Enter an age from 18 to 120.')
  if (!/^[a-z0-9_]{3,24}$/.test(username))
    throw new Error('Username must be 3–24 letters, numbers or underscores.')
  if ((countryRequired || countryCode) && !isCountryCode(countryCode))
    throw new Error('Select your country of residence.')
  return {
    first_name: firstName,
    last_name: lastName,
    age,
    username,
    country_code: countryCode || null,
    sex,
  }
}

export function validatedEmail(value) {
  const email = String(value ?? '').trim()
  if (!emailPattern.test(email) || email.length > 254)
    throw new Error('Enter a valid email address.')
  return email
}

// Build the signup payload with the minimum required profile metadata.
export function registrationFields(form) {
  const profile = profileFields(form)
  const email = validatedEmail(form.email)
  const password = String(form.password ?? '')
  if (password.length < 12 || password.length > 128)
    throw new Error('Choose a password with 12–128 characters.')
  if (password !== form.passwordConfirm) throw new Error('The passwords do not match.')
  const { sex, ...metadata } = profile
  return { email, password, metadata: { ...metadata, ...(sex ? { sex } : {}) } }
}

// Translate known authentication failures without exposing raw provider errors.
export function authMessage(error, mode, invited = false) {
  const code = error?.code
  if (['invalid_credentials', 'user_not_found'].includes(code))
    return 'Email or password is incorrect.'
  if (code === 'email_not_confirmed')
    return 'Confirm your email using the link in your inbox, then sign in.'
  if (code === 'weak_password') return 'Choose a stronger password with at least 12 characters.'
  if (['otp_expired', 'flow_state_expired', 'flow_state_not_found'].includes(code))
    return 'This email link is expired or has already been used. Request a new link.'
  if (code === 'same_password') return 'Choose a password different from your current password.'
  if (code === 'email_address_not_authorized')
    return 'Email delivery is restricted until the beta email service is configured.'
  if (
    error?.status === 429 ||
    ['over_email_send_rate_limit', 'over_request_rate_limit'].includes(code)
  )
    return 'Email or authentication rate limit reached. Wait before trying again.'
  if (mode === 'register')
    return invited
      ? 'Unable to create the account. Check that you used the invited email address and a unique username, or contact the beta organiser.'
      : 'Unable to create the account. Check your details or try a different username.'
  if (mode === 'forgot') return 'Unable to request a reset email. Please try again later.'
  if (mode === 'reset')
    return 'Unable to update the password. Request a new reset link and try again.'
  return 'Unable to sign in. Check your connection and credentials.'
}

// Supabase's implicit email link includes its token and type in the fragment.
// Do not display or persist token values; only compare them during initialisation.
export function recoveryRedirect(location) {
  if (!location) return { token: null, error: '' }
  const hash = new URLSearchParams(String(location.hash || '').replace(/^#/, ''))
  const query = new URLSearchParams(String(location.search || ''))
  const hasError =
    hash.has('error') || hash.has('error_code') || query.has('error') || query.has('error_code')
  return {
    token: !hasError && hash.get('type') === 'recovery' ? hash.get('access_token') : null,
    error: hasError
      ? 'This email link is invalid, expired or already used. Request a fresh link.'
      : '',
  }
}
