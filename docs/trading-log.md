# v0.7.1 — Trading Log

The Trading Log is an independent milestone before the invite-only mobile beta.
It works even when live market data is unavailable. It never submits trades,
accesses a brokerage account, requests an amount, or infers whether a position
was opened or closed.

## Database setup (existing v0.7.0 project)

In the project's Supabase SQL Editor, create a **new query** and run
`supabase/002_trading_log.sql` once. It is also safe to rerun against the same
schema. It does not change existing authentication, accounts or country data.
Keep the existing `schema.sql` and `001_country.sql` intact.

A quick setup check (no personal rows returned):

```sql
select
  to_regclass('public.trading_log') is not null as trading_log_exists,
  coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.trading_log')), false) as row_security_enabled,
  (select count(*) from pg_policies where schemaname = 'public' and tablename = 'trading_log') = 4 as four_owner_policies,
  to_regclass('buy_admin.trade_outcomes_by_symbol') is not null as analytics_view_exists;
```

All four results should be true. This checks setup, not the live isolation test.
If the migration fails, preserve the existing schema and investigate the error.
Do not disable row-level security or put a service-role key into the app.

## How to use it

1. Open a scanner candidate or research report and choose **Log position**,
   or open **Trading log** and enter a symbol manually.
2. Select the historical opening date and whether it is an actual or practice
   position. Each entry is separate, even when symbols repeat. The source is
   recorded automatically as scanner, research or manual.
3. When you close a position, record the closing date and the signed total
   realised return percentage (positive, zero or negative). For a partial sale
   strategy, record the combined return when the whole position closes.
   This initial release does not track share quantities or individual exits.
4. Review open/closed history and holding time. Edit the closing result or
   remove a mistaken entry; remove and re-record an incorrect symbol or type.
5. The personal summary is an unweighted mean of recorded closed returns, not
   the return of a portfolio. It is calculated from the selected actual or
   practice history (up to 2,000 most recent entries; a limit notice is shown).

Practice and actual positions never get mixed in the summary. On the hosted
fictional-data preview, entries started from scanner/research are always
practice entries; manual actual entries are allowed without market-data calls.
Synthetic DEMO01–DEMO24 symbols cannot be marked actual, even through the
database API. Actual return reporting is manual; no recovery or return is
predicted or guaranteed. A loss below -100% is not accepted because this version
is for unleveraged long stock positions, not short positions or leveraged
derivatives.

## Internal beta outcome research

Users can optionally include actual closed positions in internal combined
statistics. The checkbox defaults off and may be changed later. No practice
records, open trades, monetary amounts, email addresses, names or account
identifiers are exposed in the aggregate views. The database administrator
can access the underlying data when necessary to maintain the service, but
regular signed-in users can only read and change their own records.

In the Supabase SQL Editor, the project administrator can query:

```sql
select * from buy_admin.trade_outcomes_by_symbol order by symbol;
select * from buy_admin.trade_outcomes_by_origin order by origin;
```

The views require at least five distinct consenting reporting users per group.
An empty result is expected in the owner-only demo and for smaller groups.
The views include positive/flat/negative close counts, percentage positive,
mean and median reported return, and average holding days. They are restricted
to the non-public buy_admin schema; do not expose this schema via the Data API,
grant app users access, or publish small group summaries. The aggregate
threshold reduces disclosure risk but does not guarantee anonymisation.

Results are self-reported, influenced by selection and reporting bias, and
not proof that the strategy works or produced an individual's outcome.
No amounts are stored, so capital-weighted returns cannot be calculated.
These views recalculate from the currently retained opt-in records: deletions
and opt-outs remove the corresponding reports from new calculations.

Before external registration, explain the journal and optional analytics
purpose in the beta privacy notice, establish retention and deletion processes,
and review the legal basis, hosting and any other data-use purposes. Do not
reuse individual records for sale or unrelated purposes without a separate
lawful-basis and compatibility review.

References:
- https://supabase.com/docs/guides/database/postgres/row-level-security
- https://commission.europa.eu/law/law-topic/data-protection/information-business-and-organisations/principles-gdpr_en

## Verification

Run `npm test`, `npm run lint` and `npm run build`. Then use the owner account
on the hosted or local app to enter a **practice** position, close it with a
positive return, correct it to a loss, refresh to check persistence, and remove
it. Also verify multiple positions in the same symbol. Before opening the beta,
test two independent confirmed accounts to verify cross-account isolation and
test iPhone/Android screen sizes and touch inputs.
