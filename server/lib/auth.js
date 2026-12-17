/**
 * Server authentication and profile verification
 *
 * Validates public project configuration, verifies tokens through Supabase, reads user-scoped
 * profiles and acknowledgements, and checks beta membership.
 */

import { createHash } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { isCountryCode } from '../../src/lib/countries.js'
import { isSex } from '../../src/lib/sex.js'
import {
  RISK_DISCLOSURE_VERSION,
  hasAcceptedRiskDisclosure,
} from '../../src/lib/risk-disclosure.js'

export class AuthError extends Error {
  constructor(status, code, message) {
    super(message)
    this.status = status
    this.code = code
  }
}

// Only Supabase-hosted projects and the current publishable key format are
// supported in this prototype. Secret/service-role keys are never accepted.
export function readAuthConfig({ url = '', key = '' } = {}) {
  try {
    const parsed = new URL(url.trim())
    if (
      parsed.protocol !== 'https:' ||
      !/^[a-z0-9]+\.supabase\.co$/.test(parsed.hostname) ||
      parsed.port ||
      parsed.username ||
      parsed.password ||
      parsed.pathname !== '/' ||
      parsed.search ||
      parsed.hash ||
      !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key.trim())
    )
      return null
    return { url: parsed.origin, key: key.trim() }
  } catch {
    return null
  }
}

const credentialsError = () =>
  new AuthError(401, 'AUTH_INVALID', 'Your session is invalid or expired. Please sign in again.')

export function createSupabaseAuth({
  url = process.env.SUPABASE_URL || '',
  key = process.env.SUPABASE_PUBLISHABLE_KEY || '',
  clientFactory = createClient,
  now = Date.now,
  cacheMs = 30_000,
  maxEntries = 300,
} = {}) {
  const config = readAuthConfig({ url, key })
  const cache = new Map(),
    pending = new Map()

  // Per-request client: use the caller’s bearer token without persisting server sessions.
  function scopedClient(token) {
    return clientFactory(config.url, config.key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { Authorization: 'Bearer ' + token } },
    })
  }

  async function readRiskDisclosure(client, userId) {
    try {
      const row = await client
        .from('risk_disclaimer_acceptances')
        .select('version,accepted_at')
        .eq('user_id', userId)
        .eq('version', RISK_DISCLOSURE_VERSION)
        .maybeSingle()
      if (row.error) throw row.error
      const record = { version: RISK_DISCLOSURE_VERSION, acceptedAt: row.data?.accepted_at ?? null }
      if (
        row.data &&
        (row.data.version !== RISK_DISCLOSURE_VERSION || !hasAcceptedRiskDisclosure(record))
      )
        throw new Error('Invalid acknowledgement')
      return record
    } catch {
      throw new AuthError(
        503,
        'RISK_DISCLOSURE_UNAVAILABLE',
        'Investment risk acknowledgement is unavailable. Ask the project owner to apply the database migration.',
      )
    }
  }

  // Verify identity with Supabase, then retrieve the matching adult profile and risk record.
  async function load(token) {
    const client = scopedClient(token)
    let result
    try {
      result = await client.auth.getUser(token)
    } catch {
      throw new AuthError(
        503,
        'AUTH_UNAVAILABLE',
        'Authentication service is temporarily unavailable.',
      )
    }
    if (result.error) {
      if (!result.error.status || result.error.status >= 500 || result.error.status === 429) {
        throw new AuthError(
          503,
          'AUTH_UNAVAILABLE',
          'Authentication service is temporarily unavailable.',
        )
      }
      throw credentialsError()
    }
    const user = result.data?.user
    if (!user?.id || !user.email || !user.email_confirmed_at) throw credentialsError()
    let profile
    try {
      const row = await client
        .from('profiles')
        .select('id,first_name,last_name,age,username,country_code,sex')
        .eq('id', user.id)
        .maybeSingle()
      if (row.error) throw row.error
      profile = row.data
    } catch {
      throw new AuthError(
        503,
        'PROFILE_UNAVAILABLE',
        'Account profile is unavailable. Check the database setup.',
      )
    }
    if (
      !profile ||
      profile.id !== user.id ||
      !Number.isInteger(profile.age) ||
      profile.age < 18 ||
      profile.age > 120
    ) {
      throw new AuthError(403, 'PROFILE_REQUIRED', 'A completed adult beta profile is required.')
    }
    const riskDisclosure = await readRiskDisclosure(client, user.id)
    return {
      id: user.id,
      email: user.email,
      firstName: profile.first_name,
      lastName: profile.last_name,
      age: profile.age,
      username: profile.username,
      countryCode: isCountryCode(profile.country_code) ? profile.country_code : null,
      sex: isSex(profile.sex) ? profile.sex : null,
      riskDisclosure,
    }
  }

  return {
    publicConfig: config
      ? { configured: true, url: config.url, publishableKey: config.key }
      : { configured: false },
    // Public signup readiness and authenticated invitation checks fail closed.
    async betaSignupReady() {
      if (!config) return false
      try {
        const client = clientFactory(config.url, config.key, {
          auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        })
        const result = await client.rpc('buy_beta_signup_ready')
        return !result.error && result.data === true
      } catch {
        return false
      }
    },
    async isBetaMember(header) {
      // Called only after verify() validates the token and user's profile.
      // No client-provided email or ID; the SQL function uses auth.uid().
      try {
        const result = await scopedClient(header.slice(7)).rpc('buy_beta_has_access')
        if (result.error || typeof result.data !== 'boolean')
          throw new Error('Invitation check unavailable')
        return result.data === true
      } catch {
        throw new AuthError(
          503,
          'BETA_ACCESS_UNAVAILABLE',
          'Beta access could not be verified. Please try again later.',
        )
      }
    },
    // Called after the API verifies identity and beta access. RLS and column
    // grants prevent assigning other users’ IDs or timestamps.
    async acceptRiskDisclosure(header, account) {
      const client = scopedClient(header.slice(7))
      const existing = await readRiskDisclosure(client, account.id)
      if (hasAcceptedRiskDisclosure(existing)) return existing
      try {
        const { error } = await client
          .from('risk_disclaimer_acceptances')
          .insert({ version: RISK_DISCLOSURE_VERSION })
        // A concurrent acceptance may have already created the immutable row.
        if (error && error.code !== '23505') throw error
      } catch {
        throw new AuthError(
          503,
          'RISK_ACCEPTANCE_FAILED',
          'Unable to save your acknowledgement. Please try again.',
        )
      }
      const disclosure = await readRiskDisclosure(client, account.id)
      if (!hasAcceptedRiskDisclosure(disclosure))
        throw new AuthError(
          503,
          'RISK_ACCEPTANCE_FAILED',
          'Unable to verify your acknowledgement. Please try again.',
        )
      return disclosure
    },
    // Validate credentials and safely deduplicate/cache verified account lookups.
    async verify(header, { fresh = false } = {}) {
      if (!config)
        throw new AuthError(
          503,
          'AUTH_NOT_CONFIGURED',
          'Configure Supabase on the BUY THE DEEP server.',
        )
      if (
        typeof header !== 'string' ||
        !/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(header) ||
        header.length > 10_000
      ) {
        throw new AuthError(401, 'AUTH_REQUIRED', 'Sign in to access BUY THE DEEP.')
      }
      const token = header.slice(7)
      const id = createHash('sha256').update(token).digest('hex')
      const saved = cache.get(id)
      if (!fresh && saved?.expires > now()) return saved.account
      if (pending.has(id)) return pending.get(id)
      const request = (async () => {
        const account = await load(token)
        // The payload is only read AFTER Supabase verified the token. Never
        // extend cache validity beyond its signed expiry.
        let exp = 0
        try {
          exp =
            JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')).exp * 1000
        } catch {
          /* No cache. */
        }
        if (!Number.isFinite(exp) || exp <= now()) throw credentialsError()
        // Do not cache missing acceptance: the next request must see a
        // just-persisted acknowledgement, including on another device.
        if (hasAcceptedRiskDisclosure(account.riskDisclosure))
          cache.set(id, { account, expires: Math.min(now() + cacheMs, exp) })
        else cache.delete(id)
        if (cache.size > maxEntries) cache.delete(cache.keys().next().value)
        return account
      })()
      pending.set(id, request)
      try {
        return await request
      } finally {
        pending.delete(id)
      }
    },
  }
}
