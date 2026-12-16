// Initial product assumptions. These are configuration, not validated signals.
export const strategy = Object.freeze({
  universe: 'S&P 500 + Nasdaq-100',
  minMarketCapUsd: 10_000_000_000,
  minInstitutionalOwnershipPct: 50,
  emaDays: 21,
  priceRangeWeeks: 52,
  financialHistoryYears: 5,
  exitTargetsPct: [5, 10],
})
