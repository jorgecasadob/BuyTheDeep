/** Local test-only hosted billing; payment status always comes from the authenticated API. */
import { useEffect, useRef, useState } from 'react'
import { useLanguage } from '../lib/language-context.js'
import { apiFetch } from '../lib/auth-client.js'

const button =
  'min-h-11 rounded-lg border border-brand-line px-4 py-2.5 text-sm font-bold disabled:opacity-50'
const primary = 'min-h-11 glass-primary px-4 py-2.5 text-sm font-bold disabled:opacity-50'

async function call(path, method = 'GET', language) {
  const response = await apiFetch('/api/billing/' + path, {
    method,
    headers: language ? { 'Accept-Language': language } : {},
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.message || 'Test billing is temporarily unavailable.')
  return result
}

function redirect(url, hosts) {
  const destination = new URL(url)
  if (
    destination.protocol !== 'https:' ||
    !hosts.includes(destination.host) ||
    destination.username ||
    destination.password
  ) {
    throw new Error('Test billing is temporarily unavailable.')
  }
  // Browser Back restores this history entry instead of using Stripe's return_url.
  const source = new URL(window.location.href)
  source.searchParams.set('billing', 'return')
  window.history.replaceState(window.history.state, '', source.href)
  window.location.assign(destination.href)
}

export default function BillingSandbox() {
  const { t, locale, language, errorText } = useLanguage()
  const [data, setData] = useState(null)
  const [refreshing, setRefreshing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const panel = useRef(null)
  useEffect(() => {
    let mounted = true
    function loadBilling() {
      const url = new URL(window.location.href)
      if (url.searchParams.get('billing') === 'return') {
        url.searchParams.delete('billing')
        window.history.replaceState(window.history.state, '', url.href)
        panel.current?.scrollIntoView({ block: 'center', behavior: 'instant' })
      }
      call('status')
        .then((result) => {
          if (mounted) setData(result)
        })
        .catch((err) => {
          if (mounted) setError(err.message)
        })
    }
    function onPageShow(event) {
      // A cached page resumes without another React mount.
      if (event.persisted) loadBilling()
    }
    loadBilling()
    window.addEventListener('pageshow', onPageShow)
    return () => {
      mounted = false
      window.removeEventListener('pageshow', onPageShow)
    }
  }, [])

  async function run(action) {
    // Status reads are independent. Keep checkout and payment actions mutually exclusive.
    const isRefresh = action === 'status'
    if (isRefresh ? refreshing : busy) return
    const setPending = isRefresh ? setRefreshing : setBusy
    setPending(true)
    setError('')
    try {
      if (action === 'status') setData(await call('status'))
      else {
        const result = await call(action, 'POST', language)
        if (action === 'checkout') redirect(result.url, ['checkout.stripe.com'])
        else if (action === 'portal') redirect(result.url, ['billing.stripe.com'])
        else setData(await call('status'))
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setPending(false)
    }
  }
  const statusLabels = {
    none: 'No test subscription',
    checkout_open: 'Test checkout open',
    pending: 'Awaiting confirmed payment',
    paid: 'Test payment confirmed',
  }
  const price = data?.price
  return (
    <section
      ref={panel}
      className="rounded-xl border border-brand-gold/30 bg-brand-panel p-5 sm:p-6"
      aria-label={t('Subscription sandbox')}
    >
      <h2 className="text-lg font-semibold">{t('Subscription sandbox')}</h2>
      <p className="mt-1 text-sm text-neutral-400">
        {t('Test mode only. No real money is charged and app access does not change.')}
      </p>
      {data && price ? (
        <>
          <div className="mt-5 flex flex-wrap items-baseline justify-between gap-3">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-semibold text-brand-emerald-soft">
                {new Intl.NumberFormat(locale, {
                  style: 'currency',
                  currency: price.currency,
                }).format(price.amountMinor / 100)}
              </span>
              <span className="text-sm text-neutral-400">
                {t(price.interval === 'month' ? 'per month' : 'per year')}
              </span>
            </div>
            <span className="text-sm text-neutral-300" role="status">
              {t(statusLabels[data.state] || 'Awaiting confirmed payment')}
            </span>
          </div>
          <aside className="mt-4 flex items-start gap-3 rounded-2xl border border-brand-emerald-soft/25 bg-brand-emerald-soft/5 p-4">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="currentColor"
              className="mt-0.5 size-6 shrink-0 text-brand-emerald-soft"
            >
              <ellipse cx="4" cy="10" rx="2" ry="2.7" transform="rotate(-23 4 10)" />
              <ellipse cx="9" cy="5.5" rx="2" ry="3" />
              <ellipse cx="15" cy="5.5" rx="2" ry="3" />
              <ellipse cx="20" cy="10" rx="2" ry="2.7" transform="rotate(23 20 10)" />
              <path d="M5 18c0-3 4-8 7-8s7 5 7 8c0 4-4 3-7 2s-7 2-7-2Z" />
            </svg>
            <div>
              <h3 className="font-semibold text-brand-emerald-soft">
                {t('Helping Madrid’s stray dogs')}
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-neutral-300">
                {data.animalCarePledge?.[language] ?? data.animalCarePledge?.en}
              </p>
            </div>
          </aside>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {['none', 'checkout_open'].includes(data.state) && (
              <button
                type="button"
                className={primary}
                disabled={busy}
                onClick={() => run('checkout')}
              >
                {t(
                  data.state === 'checkout_open'
                    ? 'Resume test checkout'
                    : 'Test card / Apple Pay / Google Pay',
                )}
              </button>
            )}
            {data.bankTransfer && data.state === 'none' && (
              <button
                type="button"
                className={button}
                disabled={busy}
                onClick={() => run('bank-transfer')}
              >
                {t('Request test bank transfer')}
              </button>
            )}
            {data.invoiceUrl && (
              <button
                type="button"
                className={primary}
                disabled={busy}
                onClick={() => {
                  try {
                    redirect(data.invoiceUrl, ['invoice.stripe.com', 'pay.stripe.com'])
                  } catch (err) {
                    setError(err.message)
                  }
                }}
              >
                {t('View Stripe invoice and bank details')}
              </button>
            )}
            {data.canManage && (
              <button
                type="button"
                className={button}
                disabled={busy}
                onClick={() => run('portal')}
              >
                {t('Manage test subscription')}
              </button>
            )}
          </div>
          {data.state === 'pending' && !data.invoiceUrl && (
            <p className="mt-3 text-xs text-neutral-400">
              {t('If you requested a bank transfer, refresh once Stripe has prepared the invoice.')}
            </p>
          )}
          {['none', 'checkout_open'].includes(data.state) && (
            <p className="mt-3 text-xs text-neutral-400">
              {t('Available payment methods depend on your device and Stripe test configuration.')}
            </p>
          )}
        </>
      ) : (
        !error && (
          <p className="mt-4 text-sm text-neutral-400" role="status">
            {t('Loading test billing…')}
          </p>
        )
      )}
      {error && (
        <p className="mt-3 text-sm text-rose-300" role="alert">
          {errorText(error)}
        </p>
      )}
      <button
        type="button"
        disabled={refreshing}
        aria-busy={refreshing}
        onClick={() => run('status')}
        className={button + ' mt-4'}
      >
        {t('Refresh billing status')}
      </button>
    </section>
  )
}
