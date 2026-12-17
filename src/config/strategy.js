/**
 * Strategy configuration
 *
 * Defines the initial research parameters shared by the client and analysis engine. These are
 * provisional assumptions, not validated trading signals.
 */

// Initial product assumptions. These are configuration, not validated signals.
export const strategy = Object.freeze({
  universe: 'Curated US-listed large-cap candidates',
  minMarketCapUsd: 10_000_000_000,
  minInstitutionalOwnershipPct: 50,
  emaDays: 21,
  priceRangeWeeks: 52,
  financialHistoryYears: 5,
  exitTargetsPct: [5, 10],
})
