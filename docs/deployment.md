# Hosted beta

Render builds the [Dockerfile](../Dockerfile) in two stages. Node 24 builds the Vite client.
Python 3.12 runs Flask through Gunicorn and serves both the client and API on the same origin.
Keep a single threaded worker so requests share the scanner state and cache.

1. Configure Supabase using [authentication](authentication.md) and review the [private beta](private-beta.md) settings. Supply secrets through the hosting environment.
2. Follow [beta approvals](beta-approvals.md) for the application workflow. Verify the reviewer's identity and email delivery before inviting testers.
3. Check [company portfolio prerequisites](code-map.md#company-portfolio) before enabling the board. The private setup is separate from the public migrations.
4. Verify the deployed commit. In a separate browser profile, check sign-in, the historical snapshot date, and the holdings visible to an approved guest. Keep review controls and account growth private.

Hosted equities use the bundled archive. The hosted scanner does not need an FMP key.

---

# Archived v0.7.0 Express deployment

These older steps apply only to the retired Node service.

This release adds a same-origin production build. Express serves the Vite output
and authenticated API from the same HTTPS URL. Local `npm run dev` is unchanged:
it still uses your personal FMP key and local shared request-budget/cache files.

**The hosted build is an owner-only demonstration, not a live-data beta.**
It uses 24 explicitly fictional symbols DEMO01–DEMO24, synthetic prices, 20
years of example chart data and five annual periods. It uses no FMP API calls,
does not load the live local cache, and cannot access real market quotes even
if an FMP key is accidentally configured. The verified email must match the
configured owner email for every protected route. Registration is hidden in the
hosted UI: disable new signups at Supabase for this owner-only deployment too,
because users can otherwise contact Supabase Auth outside the app. Existing
accounts, password recovery and the country editor remain supported. No new
database migration is needed for an already-working v0.6.1 project.

## Deployment to Render

1. Run `npm test` and `npm run build` on your Mac, commit and push the update
   to GitHub. Never commit `server/.env`.
2. In Render, choose **New > Web Service**, connect GitHub, and select the
   BuyTheDeep repository. Authorize access to this repository only.
3. Choose the **Free** instance and the following settings. Leave the root
   directory blank (repository root). The free instance can sleep and has
   temporary local storage. Do not select a paid instance.

   | Setting | Value |
   | --- | --- |
   | Name | buy-the-deep (or another available name) |
   | Branch | main |
   | Runtime | Node |
   | Build Command | `npm ci --include=dev --include=optional && npm run build` |
   | Start Command | `npm start` |
   | Health Check Path | `/healthz` |
   | Node version | from the existing `.nvmrc` (24) |

4. Set the following environment variables in the Render dashboard:
   - `SUPABASE_URL`: existing project's HTTPS URL.
   - `SUPABASE_PUBLISHABLE_KEY`: existing project's publishable key.
   - `BETA_OWNER_EMAIL`: the email address of the existing verified owner
     account. Enter it in Render, not into GitHub or chat.
   - `NODE_ENV`: production.

   Do NOT add FMP_API_KEY, a Supabase secret/service-role key, or a database
   password. Render supplies PORT automatically. On Render, the server listens
   on all interfaces as required by the platform. Local `npm start` uses
   loopback by default and requires BETA_OWNER_EMAIL in the environment.
5. In Supabase Auth settings, keep email verification enabled and disable new
   signups during the owner-only phase. After Render creates the HTTPS URL,
   set the Supabase Site URL to that exact origin and allow that exact redirect
   URL. Keep the existing localhost URL in the additional allowed redirect
   URLs if needed for personal development.
6. Start the free service. Check the health endpoint, sign in with the existing
   verified account, inspect the scanner, five-year financials and chart, and
   check country editing and sign-out. Verify on a phone. Confirm that using
   a real ticker returns the fictional-demo-only explanation, not market data.
   Password reset must be tested separately using a project-team address.

## Before expanding access

Do not share this deployment URL as a beta for outside testers yet. The gate
allows only the specified owner. Set up custom SMTP, a controlled invitation
flow, privacy notice and deletion process before permitting external signups.
Confirm FMP's applicable display and redistribution rights before enabling live
data. The live shared scanner budget and cache need durable shared storage and
concurrency/rate-limit review before deployment; Render's free local filesystem
does not preserve them across spin-downs. No change to those development-only
stores is required to run the synthetic demo.

References:
- https://render.com/docs/deploy-node-express-app
- https://render.com/docs/web-services
- https://render.com/docs/free
- https://supabase.com/docs/guides/auth/redirect-urls
- https://supabase.com/docs/guides/auth/auth-smtp
- https://site.financialmodelingprep.com/terms-of-service

## v0.7.2 upgrade

Apply the [new migration](risk-disclosure-and-account.md) before pushing this release. Optionally add BETA_OWNER_ID to the Render environment using the verified owner's Supabase account UUID. The UUID takes precedence over the existing BETA_OWNER_EMAIL and permits confirmed email changes without locking the owner out. No live market data or external beta access is enabled.

## v0.8.0 private beta extension

Use [the private beta guide](private-beta.md) to prepare invited access. The
existing owner-only, synthetic-data deployment remains the default.
