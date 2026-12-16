# BUY server

Local development Express backend. The FMP API key remains on the server.

1. Copy `.env.example` to `.env` within this folder.
2. Open `.env` on your own computer and enter your FMP API key.
3. From the project root, run `npm run dev` (starts Express and Vite together).
4. Open the Vite localhost URL and request an AAPL quote.

Endpoints:

- `GET /api/status` gives the provider name and whether a key is configured; it
  does not verify connectivity.
- `GET /api/quote?symbol=AAPL` makes a server-side FMP request and returns
  only selected quote fields. A successful response proves connectivity.

- `GET /api/analyse?symbol=AAPL` retrieves up to eight data sets and returns a
  five-year company report with provisional, auditable score components. Reports
  are cached for 15 minutes. Ownership is explicitly unavailable and no full
  qualifying score is produced.

The client uses documented `stable/quote` and falls back to
`stable/historical-price-eod/light` on plan restrictions. Latest historical
prices are always explicitly labelled end-of-day. The API caches successful
results for 60 seconds and deduplicates simultaneous requests. It reports
missing keys, rate limits, access errors and malformed data without disclosing
provider URLs or secrets. Market timestamps and retrieval times remain separate.

Tests use synthetic fixtures to verify behaviour; a real quote requires your own
valid FMP API key and network access. The server binds to loopback only. No
authentication, persistence, full-market scan, production deployment, or public
data licensing is implemented yet.

Docs: https://site.financialmodelingprep.com/developer/docs/quickstart
