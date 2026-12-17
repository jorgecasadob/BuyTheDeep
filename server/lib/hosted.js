/**
 * Production web host
 *
 * Serves only the built client and authenticated synthetic API, sets security headers and exposes
 * the health endpoint.
 */

import express from 'express'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApp } from '../app.js'
import { createSupabaseAuth } from './auth.js'
import { readBetaPrivacy } from './beta.js'

const defaultDist = fileURLToPath(new URL('../../dist/', import.meta.url))

export function createHostedApp({
  auth = createSupabaseAuth(),
  ownerEmail = process.env.BETA_OWNER_EMAIL || '',
  ownerId = process.env.BETA_OWNER_ID || '',
  betaMode = process.env.BETA_ACCESS_MODE || 'owner',
  privacy = { ...readBetaPrivacy(), reviewed: process.env.BETA_PRIVACY_REVIEWED === 'true' },
  dist = defaultDist,
} = {}) {
  const index = resolve(dist, 'index.html')
  if (!existsSync(index)) throw new Error('Missing production build. Run npm run build first.')
  const app = express()
  app.disable('x-powered-by')
  // Only serve the built frontend. Never expose the source tree or .env file.
  const api = createApp({ auth, demo: true, ownerEmail, ownerId, betaMode, privacy })
  const supabase = new URL(auth.publicConfig.url).origin
  // Apply restrictive security headers before exposing any application route.
  app.use((_req, res, next) => {
    res.set({
      'Content-Security-Policy':
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' " +
        supabase +
        "; img-src 'self' data:; font-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'X-Robots-Tag': 'noindex, nofollow',
    })
    next()
  })
  // Health check, authenticated API and compiled frontend assets.
  app.get('/healthz', (_req, res) => res.type('text').send('ok'))
  app.use(api)
  app.use(
    '/assets',
    express.static(resolve(dist, 'assets'), {
      maxAge: '1y',
      immutable: true,
      index: false,
      fallthrough: false,
    }),
  )
  app.use(express.static(dist, { index: false, dotfiles: 'deny', maxAge: 0 }))
  // The app only needs its root route, including Supabase email link fragments.
  app.get('/', (_req, res) => res.set('Cache-Control', 'no-store').sendFile(index))
  return app
}
