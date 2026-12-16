import express from 'express'
import { createFmpClient, ProviderError } from './lib/fmp.js'
import { createResearchService } from './lib/research-service.js'

export function createApp({ client = createFmpClient({ apiKey: process.env.FMP_API_KEY || '' }) } = {}) {
  const research = createResearchService({ client })
  const app = express()
  app.disable('x-powered-by')
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })
  app.get('/api/status', (_req, res) => {
    res.json({ provider: 'Financial Modeling Prep', configured: client.configured })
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
  return app
}
