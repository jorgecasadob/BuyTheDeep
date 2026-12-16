// Initial product universe: 70 hand-selected large, familiar US-listed businesses.
// NOT the FMP entitlement list or a complete index constituent list. Coverage is
// measured on the server. Review memberships, size and tradability periodically.
export const UNIVERSE = Object.freeze([
  'AAPL','MSFT','NVDA','AMD','INTC','AVGO','QCOM','GOOGL','AMZN','META',
  'ORCL','CRM','ADBE','NOW','PLTR','IBM','CSCO','MU','TXN','AMAT',
  'LRCX','KLAC','ANET','ADI','PANW','CRWD','SNPS','CDNS','INTU','SHOP',
  'TSLA','UBER','ABNB','NFLX','DIS','SPOT','BKNG','MCD','SBUX','NKE',
  'COST','WMT','TGT','HD','LOW','PG','KO','PEP','MDLZ','CL',
  'LLY','JNJ','UNH','ABBV','MRK','PFE','TMO','ABT','AMGN','ISRG',
  'CAT','DE','GE','HON','RTX','LMT','BA','UPS','XOM','CVX',
])
export const SCAN_SETTINGS = Object.freeze({ minMarketCap: 10e9, minDiscount: 15, maxAnalyses: 20 })
