# Premium rollout

Merging the release leaves hosted beta behaviour unchanged until activation.
The sandbox branch and local credentials have no role in this configuration.

1. Keep invited mode, a stable owner UUID and the existing signup and privacy configuration. Keep review registration open for new signups. Review the beta notices, data redistribution rights, tax settings and Stripe account eligibility before charging.
2. Run supabase/013_premium.sql once after 012. Keep the single returned value private. Set BUY_BILLING_SECRET on the server to that value. No Supabase admin key is needed.
3. Configure the live Stripe customer portal with cancellation and payment updates. Create one active US$10 monthly recurring price with licensed usage. Set STRIPE_PRICE_ID and STRIPE_SECRET_KEY on Render. Use a restricted live key with access to prices, customers, subscriptions, invoices, Checkout and portal sessions. Keep keys out of client builds, logs and source control.
4. Set BUY_PREMIUM=live on Render only after the above steps. Confirm the invited and public paths separately. Verify a real Stripe Checkout page displays the intended amount before accepting payments. No transaction is required for this check.

## Access and reconciliation

The owner and confirmed active invitations, including existing manual approvals and group signups, stay free. Expiring a group link stops new claims. Revoked accounts stay blocked. A public applicant confirms their email, accepts the risk notice, and explicitly starts one 24-hour trial per account. No card is required. Account settings and Support remain available afterwards.

Flask checks Supabase on protected requests. The same membership predicate protects portfolio reads and the trading journal. Stripe is queried on demand when a stored paid grant expires, on trial checkout return and on refresh. The grant requires a matching active subscription with a paid latest invoice, and lasts at most five minutes or until the billing period ends. The browser rechecks every four minutes or at trial expiry. Portal changes can take up to five minutes to reach the database. Returning from checkout never grants access by itself.

Tips in Support are one-time payments of US$3, US$5 or US$10 for people using the tools. They confer no access. Track the 30% gross subscription commitment separately from tips. Charity payouts are manual.

Turning off BUY_PREMIUM removes checkout and restores the previous hosted beta flow. It does not stop Stripe renewals. Coordinate cancellation and support before disabling billing for paying users.
