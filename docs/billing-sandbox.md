# Billing sandbox — feature/payments

This is the first payment vertical slice for BuyTheDeep. It is **disabled by default**, only registered in the Flask **local demo** (`npm run dev:demo`), and rejects live Stripe API keys. The hosted Render beta always stays unchanged. No premium gating, production database migration, live charge, plan price or public announcement is included.

## Flow

- Sign in with an existing verified Supabase account and accept the current risk disclosure.
- Account settings → Subscription sandbox fetches the configured recurring Stripe test price (monthly or yearly, EUR/GBP/USD). The browser cannot supply a price, customer ID, account ID, or return URL.
- For cards/wallets, the backend creates or reuses a Stripe customer and Checkout Session. The browser navigates to Stripe's hosted HTTPS page. Stripe controls which methods are shown (enable cards, Apple Pay and Google Pay / eligible wallets in your Stripe test configuration). Returning to the app only opens Account settings; it does not mark a payment as paid.
- Optional **EUR bank transfer** uses a `send_invoice` subscription with `customer_balance` and the selected country for Stripe-provided virtual bank account details. No customer-facing personal IBAN or manual payment confirmation is needed. A hosted invoice link appears after Stripe finalizes the invoice. The customer would transfer funds using those instructions; in test mode simulate the incoming transfer inside Stripe instead. A pending/unpaid invoice is not treated as paid even if Stripe calls the parent subscription active.
- Manage test subscription opens Stripe's customer portal. Configure its features in the Stripe dashboard before testing.
- The status endpoint queries Stripe directly, meaning stale/reordered webhook receipts or a forged browser return cannot activate anything. A test payment is confirmed only for an active subscription with a paid latest invoice and positive amount paid. The UI never grants premium access in this branch.

## Configure a local sandbox (do not use live mode)

1. In Stripe, switch to a sandbox. Create one test product, e.g. BuyTheDeep Test Premium, with a **fixed recurring monthly or annual** price in EUR. Choose any nominal sandbox amount; this is not a decision on actual pricing. Copy its `price_...` ID and a sandbox `sk_test_...` key (or appropriate restricted `rk_test_...` key).
2. In your existing private `server/.env`, add the following without removing existing values. Never commit `.env` or send a secret in chat. Do not copy any of these to Render.

    ```dotenv
    BUY_BILLING_SANDBOX=1
    STRIPE_SECRET_KEY=<test secret key>
    STRIPE_PRICE_ID=<test recurring price id>
    STRIPE_WEBHOOK_SECRET=<CLI signing secret from step 3>
    BUY_BILLING_RETURN_ORIGIN=http://localhost:5173
    BUY_BILLING_BANK_TRANSFER=0
    BUY_BILLING_EU_BANK_COUNTRY=ES
    ```

3. Install/authenticate the Stripe CLI separately (if not already installed). Run the following in a terminal; it prints a signing secret `whsec_...`. Copy that value into the private environment file from step 2 and leave the listener running. This listener forwards sandbox events to the local Flask backend.

    ```sh
    stripe listen --events checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed,customer.subscription.created,customer.subscription.updated,customer.subscription.deleted,invoice.paid,invoice.payment_failed,invoice.finalized --forward-to http://127.0.0.1:3001/api/billing/webhook
    ```

4. In a separate terminal, use the project's Node version and local Python environment:

    ```sh
    nvm use
    npm run dev:demo
    ```

   Open `http://localhost:5173`, sign in, and go to **Account settings**. For standard card testing, use Stripe's published test card numbers (not any actual card). Wallet visibility varies with browser/device and account configuration. Use the same origin as `BUY_BILLING_RETURN_ORIGIN` so the signed-in session is available on return.
5. Enable the sandbox Customer Portal in Stripe's Billing settings, and test opening it from the account screen. Verify that changing or cancelling the subscription is reflected by a billing status refresh.
6. To test bank transfers, first confirm the sandbox's bank transfer capability is active, use a EUR recurring price, then set `BUY_BILLING_BANK_TRANSFER=1` and restart Flask. The default requested bank detail country is Spain (configurable to another Stripe-supported EU country). Use a separate test account with no open checkout or subscription. Simulate incoming funds in Stripe; **never send actual money to sandbox instructions**. If an invoice is not yet finalized, refresh billing status until the hosted invoice is ready. Test invoices may require Dashboard simulation instead of email delivery.
7. To turn billing off, set `BUY_BILLING_SANDBOX=0` and restart. The UI and routes disappear. For a fresh sandbox, use a separate Stripe sandbox and clean test account; do not casually remove the local mapping file while it still maps active Stripe customers.

## API surface

| Method | Route | Authentication / result |
| --- | --- | --- |
| GET | `/api/billing/status` | Verified app account; configured price, server-verified test payment status, own invoice URL if available |
| POST | `/api/billing/checkout` | Verified app account; Stripe-hosted test Checkout URL |
| POST | `/api/billing/bank-transfer` | Verified app account; create EUR test invoice subscription if enabled |
| POST | `/api/billing/portal` | Verified app account; Stripe-hosted customer portal URL |
| POST | `/api/billing/webhook` | Stripe signature on raw bytes, five-minute tolerance, test events only, deduplicated receipts |

Local-only SQLite (`server/.billing-sandbox.local`, gitignored) maps verified Supabase UUID to Stripe customer ID and stores receipt IDs/types. No payment card, IBAN, raw webhook, or Stripe secret is persisted there. SDK install is not required: the server uses its existing locked `httpx` dependency and the Stripe v1 API (`2026-12-16.endive`).

## Checks before monetization

- Decide pricing, plans, benefits, billing country/currencies, trial/refund rules and taxes; confirm Stripe eligibility, merchant/account verification, and financial market data redistribution and product terms.
- Replace local ledger with durable server-only Supabase tables and carefully scoped privileges; no customer-facing writes to billing or entitlement fields. Add migrations, data retention and account deletion handling.
- Implement webhook-driven, atomic, replay-safe reconciliation of verified subscriptions, invoice/payment status and expiry into server-side entitlements. Add renewal, failed payment, cancellations, refunds, disputes, concurrent checkout and account changes, reconciliation and monitoring. Review pricing grace periods and retry rules. This sandbox uses live test-provider status for display; receipts alone are not fulfilment.
- Check Apple Pay/Google Pay eligibility and bank transfer support on the actual Stripe account. Review PCI/security requirements, tax/invoicing and legal/compliance obligations for the paid launch. Keep hosted beta free until an explicit launch decision.
- End-to-end test in Stripe sandbox, then independently validate production configuration before enabling any real charge. Never merge payment-enforcement changes without approval.

## Stripe documentation

- https://docs.stripe.com/api/checkout/sessions/create
- https://docs.stripe.com/billing/subscriptions/bank-transfer
- https://docs.stripe.com/invoicing/bank-transfer
- https://docs.stripe.com/api/billing_portal/sessions/create
- https://docs.stripe.com/webhooks/signature
- https://docs.stripe.com/checkout/fulfillment
