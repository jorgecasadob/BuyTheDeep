/**
 * Browser authentication and protected requests
 *
 * Loads the public Supabase configuration and keeps the browser session. Only same-origin API
 * requests receive the bearer token.
 */

let clientPromise, configPromise

export function getAuthConfig() {
  if (!configPromise)
    configPromise = (async () => {
      const response = await fetch('/api/auth/config', { cache: 'no-store' })
      if (!response.ok)
        throw new Error('Authentication server unavailable. Check that the app server is running.')
      const config = await response.json()
      if (!config.configured) throw new Error('Supabase has not been configured on the server yet.')
      if (!config.url || !config.publishableKey?.startsWith('sb_publishable_'))
        throw new Error('Invalid public authentication configuration.')
      return config
    })().catch((error) => {
      configPromise = undefined
      throw error
    })
  return configPromise
}

export function getAuthClient() {
  if (!clientPromise) {
    clientPromise = Promise.all([getAuthConfig(), import('@supabase/supabase-js')])
      .then(([config, { createClient }]) => {
        return createClient(config.url, config.publishableKey, {
          auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
        })
      })
      .catch((error) => {
        clientPromise = undefined
        configPromise = undefined
        throw error
      })
  }
  return clientPromise
}

export async function apiFetch(path, options = {}) {
  // Credentials are only sent to a same-origin app API route.
  if (typeof path !== 'string' || !path.startsWith('/api/')) throw new Error('Invalid API path.')
  const client = await getAuthClient()
  const { data, error } = await client.auth.getSession()
  if (error || !data.session) throw new Error('Your session expired. Please sign in again.')
  const headers = new Headers(options.headers)
  headers.set('Authorization', 'Bearer ' + data.session.access_token)
  return fetch(path, { ...options, headers, cache: 'no-store' })
}
