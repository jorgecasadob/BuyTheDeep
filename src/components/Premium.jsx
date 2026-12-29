import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/auth-client.js'
import { useLanguage } from '../lib/language-context.js'
import AccountSettings from './AccountSettings.jsx'
import Support from './Support.jsx'

const secondary = 'glass-secondary min-h-11 px-4 py-2 text-sm font-semibold'
function useBilling() {
  const [busy, setBusy] = useState('')
  const [failed, setFailed] = useState(false)
  async function run(action, amount) {
    if (busy) return
    setBusy(amount || action)
    setFailed(false)
    try {
      const response = await apiFetch('/api/billing/' + action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount }),
      })
      if (!response.ok) throw Error()
      const result = await response.json()
      if (result.url) window.location.assign(result.url)
      else window.location.reload()
    } catch {
      setFailed(true)
      setBusy('')
    }
  }
  return { run, busy, failed }
}

export function Tip() {
  const { language } = useLanguage()
  const es = language === 'es'
  const { run, busy, failed } = useBilling()
  return (
    <section className="mt-5 rounded-2xl border border-brand-line bg-brand-panel p-5">
      <h3 className="font-semibold">{es ? 'Apoya a Buy The Deep' : 'Support Buy The Deep'}</h3>
      <p className="my-3 text-sm text-brand-muted">
        {es
          ? 'Si nuestras herramientas te han servido, puedes dejar una propina única al proyecto. Es opcional, no es una donación benéfica y no cambia tu acceso.'
          : 'Found our tools useful? Leave a one-time tip for the project. Tips are optional, are separate from charitable giving and do not change your access.'}
      </p>
      <div className="flex flex-wrap gap-2">
        {[3, 5, 10].map((amount) => (
          <button
            key={amount}
            type="button"
            className={secondary}
            disabled={!!busy}
            onClick={() => run('tip', amount)}
          >
            {busy === amount ? '…' : (es ? 'Aportar ' : 'Tip ') + 'US$' + amount}
          </button>
        ))}
      </div>
      {failed && (
        <p role="alert">
          {es
            ? 'No se pudo abrir Stripe. Inténtalo más tarde.'
            : 'Could not open Stripe. Try again later.'}
        </p>
      )}
    </section>
  )
}

export function Subscription({ plan }) {
  const { language, locale } = useLanguage()
  const es = language === 'es'
  const { run, busy, failed } = useBilling()
  const paid = plan.state === 'paid'
  const trial = plan.state === 'trial'
  function button(action, label, primary = false) {
    return (
      <button
        type="button"
        className={primary ? 'glass-primary min-h-11 px-4 py-2 text-sm font-bold' : secondary}
        disabled={!!busy}
        onClick={() => run(action)}
      >
        {busy === action ? '…' : label}
      </button>
    )
  }
  return (
    <section className="mb-5 rounded-2xl border border-brand-line bg-brand-panel p-5 text-sm leading-relaxed">
      <h2 className="text-xl font-bold">Buy The Deep Premium</h2>
      <p className="mt-2 text-brand-emerald-soft">
        {paid ? (es ? 'Suscripción activa · ' : 'Active subscription · ') : ''}
        {es ? '10 USD al mes hasta que canceles.' : 'US$10 per month until cancelled.'}
      </p>
      <p className="mt-2">
        {es
          ? 'Los datos de mercado son históricos. Stripe gestiona los pagos y recibe tu correo al iniciar el pago.'
          : 'Market data is historical. Stripe handles billing and receives your email when you start checkout.'}
      </p>
      {trial && (
        <p>
          {es ? 'Prueba gratuita hasta el ' : 'Free trial ends '}
          {new Date(plan.trialEnd).toLocaleString(locale)}
        </p>
      )}
      {(plan.state === 'eligible' || trial) && (
        <p>
          {es
            ? 'Sin tarjeta ni cobro automático al finalizar la prueba. Si te suscribes, el pago comienza hoy.'
            : 'No card or automatic charge for the trial. If you subscribe, billing starts today.'}
        </p>
      )}
      <p className="my-3 text-brand-muted">
        {es
          ? 'Caroni Trading destina el 30 % del importe bruto de las suscripciones a la protección animal en Madrid, España.'
          : 'Caroni Trading commits 30% of gross subscription payments to animal welfare in Madrid, Spain.'}
      </p>
      {(failed || plan.unavailable) && (
        <p role="alert">
          {es
            ? 'No se pudo verificar el pago. Vuelve a comprobarlo antes de pagar.'
            : 'Unable to verify billing. Refresh before trying another payment.'}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {plan.state === 'eligible' &&
          button('trial', es ? 'Probar gratis 24 horas' : 'Start 24-hour free trial', true)}
        {!paid &&
          plan.state !== 'eligible' &&
          !plan.unavailable &&
          button('checkout', es ? 'Suscribirme' : 'Subscribe', plan.state === 'locked')}
        {plan.portal &&
          !plan.unavailable &&
          button('portal', es ? 'Gestionar suscripción' : 'Manage subscription')}
        {plan.unavailable ? (
          <button type="button" className={secondary} onClick={() => window.location.reload()}>
            {es ? 'Reintentar' : 'Retry'}
          </button>
        ) : (
          plan.portal && button('refresh', es ? 'Actualizar estado' : 'Refresh status')
        )}
      </div>
    </section>
  )
}

export default function PremiumGate({
  account,
  onSignOut,
  onProfileSaved,
  renderLocked,
  children,
}) {
  const { t } = useLanguage()
  const [plan, setPlan] = useState(account.premium)
  const [support, setSupport] = useState(false)
  const active = ['paid', 'trial'].includes(plan.state)
  useEffect(() => {
    if (!active) return
    let live = true
    async function verify() {
      try {
        const response = await apiFetch('/api/account')
        const data = await response.json()
        if (!live) return
        if (!response.ok || data.id !== account.id || !data.premium) {
          window.location.reload()
          return
        }
        setPlan(data.premium)
      } catch {
        if (live) setPlan({ ...plan, state: 'locked', unavailable: true })
      }
    }
    const timer = setTimeout(
      verify,
      plan.state === 'trial'
        ? Math.min(240000, Math.max(1000, Date.parse(plan.trialEnd) - Date.now() + 500))
        : 240000,
    )
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [account.id, active, plan])
  if (active) return children(plan)
  return renderLocked(
    <>
      <nav className="mb-4 flex flex-wrap gap-2">
        <button className={secondary} onClick={() => setSupport(false)}>
          {t('Account settings')}
        </button>
        <button className={secondary} onClick={() => setSupport(true)}>
          {t('Support')}
        </button>
        <button className={secondary} onClick={onSignOut}>
          {t('Sign out')}
        </button>
      </nav>
      {support ? (
        <Support locked />
      ) : (
        <>
          <Subscription plan={plan} />
          <AccountSettings account={account} onProfileSaved={onProfileSaved} />
        </>
      )}
    </>,
  )
}
