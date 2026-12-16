import { createApp } from './app.js'

const port = Number(process.env.PORT || 3001)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be a valid TCP port.')
}
createApp().listen(port, '127.0.0.1', () => {
  console.log(`BUY server listening at http://127.0.0.1:${port}`)
  console.log(process.env.FMP_API_KEY?.trim() ? 'FMP key configured; awaiting first quote request.' : 'FMP key missing; see server/.env.example.')
})
