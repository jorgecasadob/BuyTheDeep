import express from 'express'
import { createFmpClient, ProviderError } from './lib/fmp.js'
import { createResearchService } from './lib/research-service.js'
import { createMarketScanner } from './lib/market-scanner.js'
import { AuthError, createSupabaseAuth } from './lib/auth.js'
import { createDemoClient, DEMO_SOURCE, DEMO_UNIVERSE } from './lib/demo.js'
import { hasAcceptedRiskDisclosure, validRiskAcceptance } from '../src/lib/risk-disclosure.js'

export function createApp({ client, scanStore, budget, auth = createSupabaseAuth(), demo = false, ownerEmail = '', ownerId = '' } = {}) {
  if (demo) {
    // Fail closed. The hosted demo can never call FMP or load live cache files.
    ownerEmail = ownerEmail.trim().toLowerCase()
    ownerId = ownerId.trim().toLowerCase()
    const validOwner = ownerId ? /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(ownerId) : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)
    if (!validOwner || !auth.publicConfig.configured) {
      throw new Error('Hosted demo requires Supabase configuration and a valid BETA_OWNER_ID or BETA_OWNER_EMAIL.')
    }
    client = createDemoClient()
    scanStore = undefined
    budget = undefined
  } else {
    client ??= createFmpClient({ apiKey: process.env.FMP_API_KEY || '' })
  }
  const research = createResearchService({ client })
  const scanner = createMarketScanner({ client, research, store: scanStore, budget, ...(demo ? { universe: DEMO_UNIVERSE } : {}) })
  const app = express()
  app.disable('x-powered-by')
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })
  // Only public project configuration is anonymous. This route never returns
  // a service-role key, FMP key, user record or access token.
  app.get('/api/auth/config', (_req, res) => res.json(demo ? { ...auth.publicConfig, registrationEnabled: false } : auth.publicConfig))
  app.use('/api', async (req, res, next) => {
    try {
      req.account = await auth.verify(req.get('Authorization'), { fresh: req.path === '/account' })
      if (demo && (ownerId ? req.account.id.toLowerCase() !== ownerId : req.account.email.toLowerCase() !== ownerEmail)) {
        throw new AuthError(403, 'BETA_PRIVATE', 'This hosted preview is restricted to the project owner.')
      }
      next()
    } catch (error) {
      if (error instanceof AuthError) res.status(error.status).json({ code: error.code, message: error.message })
      else res.status(503).json({ code: 'AUTH_UNAVAILABLE', message: 'Authentication service is temporarily unavailable.' })
    }
  })
  const accountResponse = account => demo ? { ...account, dataMode: 'demo', emailChangeEnabled: Boolean(ownerId) } : account
  app.get('/api/account', (req, res) => res.json(accountResponse(req.account)))
  app.post('/api/account/risk-disclosure', express.json({ limit: '2kb' }), async (req, res) => {
    if (!validRiskAcceptance(req.body, req.account.id)) {
      return res.status(400).json({ code: 'RISK_ACCEPTANCE_REQUIRED', message: 'Review and explicitly accept the current risk disclaimer for your signed-in account.' })
    }
    try {
      const riskDisclosure = await auth.acceptRiskDisclosure(req.get('Authorization'), req.account)
      if (!hasAcceptedRiskDisclosure(riskDisclosure)) throw new Error('Missing acknowledgement')
      res.json(accountResponse({ ...req.account, riskDisclosure }))
    } catch (error) {
      if (error instanceof AuthError) res.status(error.status).json({ code:error.code, message:error.message })
      else res.status(503).json({ code:'RISK_ACCEPTANCE_FAILED', message:'Unable to save your acknowledgement. Please try again.' })
    }
  })
  // The account and acknowledgement routes stay available before acceptance.
  // Every market-data route is protected even if callers bypass React.
  app.use('/api', (req, res, next) => {
    if (!hasAcceptedRiskDisclosure(req.account.riskDisclosure)) {
      return res.status(403).json({ code:'RISK_ACCEPTANCE_REQUIRED', message:'Accept the current investment risk disclaimer before using market research.' })
    }
    next()
  })
  app.get('/api/status', (_req, res) => {
    res.json({ provider: demo ? DEMO_SOURCE : 'Financial Modeling Prep', configured: client.configured })
  })
  function safeError(res, error) {
    if (error instanceof ProviderError) res.status(error.status).json({ code: error.code, message: error.message })
    else res.status(500).json({ code: 'INTERNAL_ERROR', message: 'Unexpected server error.' })
  }
  app.get('/api/scan', (_req, res) => res.json(scanner.snapshot()))
  app.post('/api/scan', (_req, res) => {
    try { res.json(scanner.start()) } catch (error) { safeError(res, error) }
  })
  app.get('/api/history', async (req, res) => {
    try { res.json(await client.priceHistory(req.query.symbol)) } catch (error) { safeError(res, error) }
  })
  app.get('/api/quote', async (req, res) => {
    try {
      res.json(await client.quote(req.query.symbol))
    } catch (error) {
      if (error instanceof ProviderError) {
        res.status(error.status).json({ code: error.code, message: error.message })
      } else {
        res.status(500).json({ code: 'INTERNAL_ERROR', message: 'Unexpected server error.' })
      }
    }
  })
  app.get('/api/analyse', async (req, res) => {
    try {
      res.json(await research.analyse(req.query.symbol))
    } catch (error) {
      if (error instanceof ProviderError) {
        res.status(error.status).json({ code: error.code, message: error.message })
      } else {
        res.status(500).json({ code: 'INTERNAL_ERROR', message: 'Unexpected company analysis error.' })
      }
    }
  })
  app.use('/api', (error, _req, res, _next) => {
    res.status(error.status === 413 ? 413 : 400).json({ code:'INVALID_REQUEST', message:'Invalid request.' })
  })
  app.use('/api', (_req, res) => res.status(404).json({ code: 'NOT_FOUND', message: 'Unknown API route.' }))
  return app
}
