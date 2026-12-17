/**
 * Versioned investment risk disclosure
 *
 * Shares the immutable disclosure text and acceptance validation between frontend and backend.
 * Any wording revision requires a new version.
 */

// Treat each released version as immutable. Any wording change requires a new
// version, an updated insert policy, and a fresh acknowledgement.
export const RISK_DISCLOSURE_VERSION = '2026-12-16.1'
export const RISK_DISCLOSURE_TITLE = 'Investment risk disclaimer'
export const RISK_DISCLOSURE_SECTIONS = Object.freeze([
  [
    'Capital at risk',
    'Investing in stocks involves risk. You can lose some or all of your invested capital. Never invest money you cannot afford to lose. Share prices may fall further, remain depressed or never recover. Volatility, market conditions, exchange rates, costs and liquidity can affect your results.',
  ],
  [
    'Research only — not financial advice',
    'BuyTheDeep provides general, educational research tools, screening criteria, financial information and examples. Do not treat this information as investment advice or instructions to trade. Nothing in this app is intended as personalised investment advice, a recommendation tailored to you, an offer or a solicitation to buy, sell or hold any investment. BuyTheDeep is not your financial adviser or broker, does not assess your financial circumstances or the suitability of investments, and does not execute trades or hold your money.',
  ],
  [
    'No guaranteed returns',
    'A discount, valuation ratio, score, price target or historical pattern does not establish that a stock is undervalued or will recover. Example return targets, including 5–10%, are illustrative only; they do not promise a profit, a recovery time or a limit on losses. Past performance and simulated results are not reliable indicators of future performance.',
  ],
  [
    'Data and decisions',
    'Market data, financial figures, rankings and calculations may be delayed, incomplete, inaccurate or unavailable. Demo data is fictional and must not be used for real trading decisions. Trading Log outcomes are self-reported, not broker-verified. Independently verify information, do your own research and seek advice from an appropriately authorised professional if needed.',
  ],
  [
    'Responsibility and rights',
    'You are responsible for your independent investment decisions. To the extent permitted by applicable law, BuyTheDeep is not responsible for investment losses resulting from reliance on its research content. Nothing in this disclaimer limits liability that cannot lawfully be limited or waives your mandatory legal or consumer rights.',
  ],
])

export const RISK_ACKNOWLEDGEMENT =
  'I have read and understood the investment risk disclaimer, including the risk of losing my invested capital, and agree to use BuyTheDeep as a research tool, not as personalised investment advice.'

export function hasAcceptedRiskDisclosure(record) {
  return (
    record?.version === RISK_DISCLOSURE_VERSION &&
    typeof record.acceptedAt === 'string' &&
    Number.isFinite(Date.parse(record.acceptedAt))
  )
}

export function validRiskAcceptance(payload, accountId) {
  return (
    payload?.accepted === true &&
    payload.version === RISK_DISCLOSURE_VERSION &&
    typeof accountId === 'string' &&
    accountId.length > 0 &&
    payload.accountId === accountId
  )
}
