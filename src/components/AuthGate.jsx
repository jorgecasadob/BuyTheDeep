/**
 * Authentication and access gate
 *
 * Handles signup, sign-in, recovery and logout, then verifies the account and its current risk
 * acknowledgement before rendering the dashboard.
 */

import EmailOptions from './EmailOptions.jsx'
import { useLanguage } from '../lib/language-context.js'
import { LanguageSwitch } from './Language.jsx'
import { ThemeSwitch } from './Theme.jsx'
import PremiumGate from './Premium.jsx'
import Brand from './Brand.jsx'
import { versions } from '../lib/signup.js'
import SignupAgreements from './SignupAgreements.jsx'
import PublicSignupAgreements from './PublicSignupAgreements.jsx'
import { publicSignupMetadata, resolvePublicSignup } from '../lib/public-signup.js'
import { legalDocuments } from '../lib/legal-documents.js'
import { betaRequest, SUPPORT_EMAIL, supportMailto } from '../lib/support.js'
import SupportLink from './SupportLink.jsx'
import BetaPrivacy from './BetaPrivacy.jsx'
import { useEffect, useRef, useState } from 'react'
import { apiFetch, getAuthClient, getAuthConfig } from '../lib/auth-client.js'
import { authMessage, registrationFields, recoveryRedirect } from '../lib/account.js'
import CountrySelect from './CountrySelect.jsx'
import SexSelect from './SexSelect.jsx'
import RiskDisclosureGate, { RiskDisclosureLink } from './RiskDisclosure.jsx'
import { RISK_DISCLOSURE_VERSION, hasAcceptedRiskDisclosure } from '../lib/risk-disclosure.js'

const emptyForm = {
  firstName: '',
  lastName: '',
  age: '',
  username: '',
  countryCode: '',
  sex: '',
  email: '',
  password: '',
  passwordConfirm: '',
}
const fieldClass =
  'mt-1.5 w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-3 text-sm text-neutral-100 outline-none placeholder:text-brand-muted focus:border-brand-emerald-soft focus:ring-1 focus:ring-brand-emerald/40 disabled:opacity-50'
const actionClass =
  'min-h-11 w-full glass-primary px-4 py-3 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50'

// Shared authentication layout, branding and pre-login support controls.
function Shell({ children, wide = false }) {
  const { t } = useLanguage()
  return (
    <main className="auth-shell flex min-h-dvh items-center justify-center bg-brand-base p-5 text-neutral-100 sm:p-8">
      <div className={wide ? 'w-full max-w-[680px]' : 'w-full max-w-[440px]'}>
        <header className="mb-7">
          <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
            <LanguageSwitch />
            <ThemeSwitch />
          </div>
          <Brand auth />
        </header>
        <section className="rounded-2xl border border-brand-line bg-brand-panel p-5 shadow-brand-auth sm:p-7">
          {children}
        </section>
        <p className="mt-5 text-center text-xs text-brand-muted">
          {t('Private research beta · Stock research, not investment advice.')}
        </p>
        <div className="mt-1 text-center">
          <SupportLink />
        </div>
      </div>
    </main>
  )
}

function Input({ label, id, type = 'text', ...props }) {
  return (
    <label htmlFor={id} className="block min-w-0 text-xs font-medium text-neutral-300">
      {label}
      <input id={id} name={id} type={type} className={fieldClass} {...props} />
    </label>
  )
}

// One form supports signup, sign-in and both stages of password recovery.
export function AuthForm({
  client,
  recovering = false,
  recoveryEmail = '',
  onRecoveryDone,
  initialMode = 'login',
  registrationEnabled = false,
  initialNotice = '',
  initialError = '',
  onLoginComplete,
  applications = false,
  premium = false,
  groupInvite = '',
  publicSignup = null,
  betaMode,
  privacy,
}) {
  const { t, errorText, locale } = useLanguage()
  const [mode, setMode] = useState(recovering ? 'reset' : groupInvite ? 'register' : initialMode)
  const [form, setForm] = useState(emptyForm)
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(initialError)
  const [notice, setNotice] = useState(initialNotice)
  const activeMode = recovering ? 'reset' : mode
  const [requestOnly, setRequestOnly] = useState(false)
  const [review, setReview] = useState(false)
  const [checked, setChecked] = useState({})
  const [legacySignup, setLegacySignup] = useState(false)
  const publicRoute = !!publicSignup && !groupInvite && !legacySignup && !premium
  const canRegister =
    (registrationEnabled || publicRoute) &&
    [privacy?.controller, privacy?.mailProvider, privacy?.contact].every(
      (value) => typeof value === 'string' && value.trim(),
    ) &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(privacy?.contact)
  const agreed = Object.keys(publicRoute ? publicSignup : versions).every((k) => checked[k] === true)
  const isRegister = activeMode === 'register'
  const requesting = isRegister && (!canRegister || requestOnly)
  const draft = requesting && review && agreed ? betaRequest(form, checked, t, locale) : null
  const isForgot = activeMode === 'forgot'
  const isReset = activeMode === 'reset'
  const creatingAccount = isRegister && !requesting
  const mismatch =
    creatingAccount && form.passwordConfirm !== '' && form.password !== form.passwordConfirm
  function change(field, value) {
    setReview(false)
    if (isRegister && (requesting || field === 'email')) setChecked({})
    setForm((previous) => ({ ...previous, [field]: value }))
  }
  function switchMode(next, request = false) {
    setReview(false)
    setRequestOnly(request)
    setChecked({})
    setMode(next)
    setError('')
    setNotice('')
    setShowPassword(false)
    setForm((previous) => ({ ...previous, password: '', passwordConfirm: '' }))
  }

  // Dispatch the current form mode to Supabase Auth and translate safe user-facing errors.
  async function submit(event) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      if (isRegister) {
        if (!agreed) return
        // Email-only requests stop at a local preview. Group links use the regular signup checks.
        if (requesting) {
          try {
            betaRequest(form, checked, t, locale)
            setReview(true)
          } catch (validation) {
            setError(validation.message)
          }
          return
        }
        let fields
        try {
          fields = registrationFields(form)
        } catch (validation) {
          setError(validation.message)
          return
        }
        const { data, error: authError } = await client.auth.signUp({
          email: fields.email,
          password: fields.password,
          options: {
            data: {
              ...fields.metadata,
              // Public enrolment has its own server-authorised receipt and never enters
              // the beta application queue or receives complimentary invited status.
              ...(publicRoute
                ? publicSignupMetadata(publicSignup)
                : {
                    acknowledgements: versions,
                    ...(groupInvite
                      ? { group_invite: groupInvite }
                      : applications
                        ? { application: 'v1', language: locale.startsWith('es') ? 'es' : 'en' }
                        : {}),
                  }),
            },
            emailRedirectTo: window.location.origin,
          },
        })
        if (authError) {
          if (groupInvite && authError.status >= 500) {
            setError(
              'Registration failed. Check your details or ask for a new group link if this one is full or expired.',
            )
            return
          }
          throw authError
        }
        if (groupInvite)
          window.history.replaceState(null, '', window.location.pathname + window.location.search)
        setChecked({})
        setForm((previous) => ({ ...previous, password: '', passwordConfirm: '' }))
        if (!data.session) {
          setMode('login')
          setNotice(
            applications && !groupInvite && !premium && !publicRoute
              ? 'Check your email to confirm your address. Once approved, simply sign in.'
              : 'Check your email for a confirmation link, then return to sign in.',
          )
        }
      } else if (isForgot) {
        const { error: authError } = await client.auth.resetPasswordForEmail(form.email.trim(), {
          redirectTo: window.location.origin,
        })
        if (authError) throw authError
        setMode('login')
        setNotice(
          'If the email belongs to an account, a reset link has been requested. Check your inbox and spam folder, then open the newest link on this device.',
        )
      } else if (isReset) {
        if (form.password.length < 12 || form.password.length > 128) {
          setError('Choose a password with 12–128 characters.')
          return
        }
        if (form.password !== form.passwordConfirm) {
          setError('The passwords do not match.')
          return
        }
        const { error: authError } = await client.auth.updateUser({ password: form.password })
        if (authError) throw authError
        setForm((previous) => ({ ...previous, password: '', passwordConfirm: '' }))
        onRecoveryDone?.()
      } else {
        const { error: authError } = await client.auth.signInWithPassword({
          email: form.email.trim(),
          password: form.password,
        })
        if (authError) throw authError
        setForm((previous) => ({ ...previous, password: '', passwordConfirm: '' }))
        onLoginComplete?.()
      }
    } catch (err) {
      setError(authMessage(err, activeMode, !applications && betaMode === 'invited'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell>
      {!isReset && !isForgot && (
        <div className="mb-6 grid grid-cols-2 gap-1 rounded-full border border-brand-line bg-neutral-950 p-1">
          {[
            ['login', t('Sign in')],
            ['register', t('Register')],
          ].map(([value, label]) => (
            <button
              type="button"
              disabled={busy}
              key={value}
              onClick={() => switchMode(value)}
              aria-pressed={mode === value}
              className="glass-segment min-h-11 px-3 py-2 text-sm font-semibold text-neutral-300"
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <h2 className="mb-2 text-xl font-bold tracking-tight">
        {isRegister
          ? requesting
            ? t('Request beta access')
            : t('Create your account')
          : isForgot
            ? t('Reset your password')
            : isReset
              ? t('Choose a new password')
              : t('Welcome back')}
      </h2>
      <p className="mb-5 text-sm text-neutral-400">
        {isRegister
          ? requesting
            ? t(
                'Enter your details and review all three documents. You can check the email before sending it. No account is created yet.',
              )
            : publicRoute
              ? locale.startsWith('es')
                ? 'Crea tu cuenta y confirma tu correo para acceder sin aprobación manual. Solo mayores de 18 años.'
                : 'Create your account and verify your email for access without manual approval. Ages 18+.'
              : groupInvite
                ? t(
                    'Group invitation · Register and confirm your email for instant access. You must be 18 or older.',
                  )
                : premium
                  ? locale.startsWith('es')
                    ? 'Confirma tu correo para probar Premium 24 horas sin tarjeta. Después, 10 USD al mes si te suscribes. Solo mayores de 18 años.'
                    : 'Confirm your email to try Premium free for 24 hours without a card. Then US$10/month if you subscribe. Ages 18+.'
                  : applications
                    ? t(
                        'Register once and confirm your email. We will email you when approved. You must be 18 or older.',
                      )
                    : betaMode === 'invited'
                      ? t(
                          'Use the exact email address you were invited with. You must be 18 or older.',
                        )
                      : t('Join the private beta. You must be 18 or older.')
          : isForgot
            ? t('Enter the email address associated with your account.')
            : isReset
              ? t('Use a strong, unique password.')
              : t('Sign in to your research dashboard.')}
      </p>
      {privacy && !isRegister && (
        <div className="mb-4">
          <BetaPrivacy privacy={privacy} />
        </div>
      )}
      {isRegister && publicSignup && !groupInvite && registrationEnabled && !premium && (
        <button
          type="button"
          className="mb-5 text-sm text-brand-gold-soft underline"
          disabled={busy}
          onClick={() => {
            switchMode('register')
            setLegacySignup(!legacySignup)
          }}
        >
          {publicRoute
            ? locale.startsWith('es')
              ? 'Tengo una invitación a la beta'
              : 'I have a beta invitation'
            : locale.startsWith('es')
              ? 'Registrarme sin invitación'
              : 'Register without an invitation'}
        </button>
      )}
      {isRegister && canRegister && !publicRoute && !applications && !draft && (
        <button
          type="button"
          className="mb-5 text-sm text-brand-gold-soft underline"
          disabled={busy}
          onClick={() => switchMode('register', !requestOnly)}
        >
          {requesting
            ? t('Already invited? Create account')
            : t('Need an invitation? Request beta access')}
        </button>
      )}
      {draft ? (
        <div className="flex flex-col gap-4 text-sm">
          <h3
            tabIndex={-1}
            ref={(node) => {
              node?.focus()
            }}
            className="font-semibold"
          >
            {t('Review your email')}
          </h3>
          <p className="break-all">{SUPPORT_EMAIL}</p>
          <pre className="whitespace-pre-wrap break-words rounded-xl border border-brand-line p-4 font-sans text-sm">
            {draft}
          </pre>
          <p className="text-xs text-brand-muted">
            {t(
              'Gmail opens the details above in a new tab. Review and send the email yourself, or copy the message to another service.',
            )}
          </p>
          <EmailOptions key={draft} href={supportMailto(t('Request beta access'), draft)} />
          <button
            type="button"
            className="glass-secondary min-h-11"
            onClick={() => setReview(false)}
          >
            {t('Edit details')}
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          {isRegister && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label={t('First name')}
                  id="firstName"
                  autoComplete="given-name"
                  maxLength={60}
                  required
                  disabled={busy}
                  value={form.firstName}
                  onChange={(e) => change('firstName', e.target.value)}
                />
                <Input
                  label={t('Last name')}
                  id="lastName"
                  autoComplete="family-name"
                  maxLength={60}
                  required
                  disabled={busy}
                  value={form.lastName}
                  onChange={(e) => change('lastName', e.target.value)}
                />
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)_5rem] gap-3">
                <Input
                  label={t('Username')}
                  id="username"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  minLength={3}
                  maxLength={24}
                  pattern="[A-Za-z0-9_]{3,24}"
                  required
                  disabled={busy}
                  value={form.username}
                  onChange={(e) => change('username', e.target.value)}
                />
                <Input
                  label={t('Age')}
                  id="age"
                  type="number"
                  inputMode="numeric"
                  min={18}
                  max={120}
                  step={1}
                  required
                  disabled={busy}
                  value={form.age}
                  onChange={(e) => change('age', e.target.value)}
                />
              </div>
              <div>
                <CountrySelect
                  value={form.countryCode}
                  onChange={(value) => change('countryCode', value)}
                  disabled={busy}
                />
                <p className="mt-1 text-[11px] text-brand-muted">
                  {t('Self-reported; helps us understand our beta audience by region.')}
                </p>
              </div>
              <SexSelect
                value={form.sex}
                onChange={(value) => change('sex', value)}
                disabled={busy}
              />
            </>
          )}
          {isReset && recoveryEmail && (
            <p className="text-sm break-all text-neutral-300">
              {t('Reset password for') + ' '}
              <strong>{recoveryEmail}</strong>
            </p>
          )}
          {!isReset && (
            <Input
              label={t('Email address')}
              id="email"
              type="email"
              autoComplete={isRegister ? 'email' : 'username'}
              autoCapitalize="none"
              spellCheck={false}
              maxLength={254}
              required
              disabled={busy}
              value={form.email}
              onChange={(e) => change('email', e.target.value)}
            />
          )}
          {!isForgot && !requesting && (
            <div>
              <Input
                label={t('Password')}
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={isRegister || isReset ? 'new-password' : 'current-password'}
                minLength={isRegister || isReset ? 12 : undefined}
                maxLength={128}
                required
                disabled={busy}
                value={form.password}
                onChange={(e) => change('password', e.target.value)}
              />
              <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                <label className="flex cursor-pointer items-center gap-2 text-neutral-400">
                  <input
                    type="checkbox"
                    checked={showPassword}
                    onChange={(e) => setShowPassword(e.target.checked)}
                    className="accent-brand-emerald"
                  />
                  {t('Show password')}
                </label>
                {!isRegister && !isReset && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => switchMode('forgot')}
                    className="font-medium text-brand-gold-soft hover:underline"
                  >
                    {t('Forgot password?')}
                  </button>
                )}
                {(isRegister || isReset) && (
                  <span className="text-brand-muted">{t('12+ characters')}</span>
                )}
              </div>
            </div>
          )}
          {(isReset || creatingAccount) && (
            <Input
              label={isReset ? t('Confirm new password') : t('Confirm password')}
              aria-invalid={mismatch || undefined}
              aria-describedby={mismatch ? 'password-mismatch' : undefined}
              id="passwordConfirm"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              required
              disabled={busy}
              value={form.passwordConfirm}
              onChange={(e) => change('passwordConfirm', e.target.value)}
            />
          )}
          {mismatch && (
            <p role="status" id="password-mismatch" className="text-xs text-rose-300">
              {t('The passwords do not match.')}
            </p>
          )}
          {error && (
            <p
              role="alert"
              className="rounded-lg border border-rose-900/70 bg-rose-950/30 p-3 text-xs leading-relaxed text-rose-200"
            >
              {errorText(error)}
            </p>
          )}
          {notice && (
            <p
              role="status"
              className="rounded-lg border border-emerald-900/70 bg-emerald-950/30 p-3 text-xs leading-relaxed text-emerald-200"
            >
              {t(notice)}
            </p>
          )}
          {isRegister &&
            (publicRoute && !requesting ? (
              <PublicSignupAgreements
                release={publicSignup}
                checked={checked}
                onChange={setChecked}
              />
            ) : (
              <SignupAgreements
                requesting={requesting}
                privacy={privacy}
                checked={checked}
                onChange={setChecked}
              />
            ))}
          <button
            type="submit"
            className={actionClass}
            disabled={busy || mismatch || (isRegister && !agreed)}
          >
            {busy
              ? t('Please wait…')
              : isRegister
                ? requesting
                  ? t('Review request')
                  : t('Create account')
                : isForgot
                  ? t('Send reset link')
                  : isReset
                    ? t('Update password')
                    : t('Sign in')}
          </button>
          {isForgot && (
            <button
              type="button"
              disabled={busy}
              onClick={() => switchMode('login')}
              className="w-full text-center text-sm text-neutral-400 hover:text-neutral-100"
            >
              {t('Back to sign in')}
            </button>
          )}
        </form>
      )}
      {!isRegister && (
        <div className="mt-5">
          <RiskDisclosureLink />
        </div>
      )}
    </Shell>
  )
}

// Session lifecycle and account gate: keep private screens unmounted until access is verified.
export default function AuthGate({ children }) {
  const { t, errorText } = useLanguage()
  const [client, setClient] = useState(null)
  const [registrationEnabled, setRegistrationEnabled] = useState(false)
  const [betaConfig, setBetaConfig] = useState(null)
  const [session, setSession] = useState(null)
  const [initializing, setInitializing] = useState(true)
  const [setupError, setSetupError] = useState('')
  const [setupAttempt, setSetupAttempt] = useState(0)
  const redirectRef = useRef(
    recoveryRedirect(typeof window === 'undefined' ? null : window.location),
  )
  const [recovering, setRecovering] = useState(false)
  const [recoveryUpdated, setRecoveryUpdated] = useState(false)
  const [linkError, setLinkError] = useState(
    () => recoveryRedirect(typeof window === 'undefined' ? null : window.location).error,
  )
  // The fragment stays out of HTTP request URLs. Recovery and confirmation hashes belong to Auth.
  const [groupInvite] = useState(() =>
    typeof window === 'undefined'
      ? ''
      : /^#join=([a-f0-9]{64})$/.exec(window.location.hash)?.[1] || '',
  )
  const [loginNotice, setLoginNotice] = useState('')
  const [profileState, setProfileState] = useState(null)
  const [accountAttempt, setAccountAttempt] = useState(0)
  const [logoutError, setLogoutError] = useState('')

  useEffect(() => {
    let active = true
    let subscription
    Promise.all([getAuthClient(), getAuthConfig()])
      .then(([supabase, config]) => {
        if (!active) return
        setClient(supabase)
        setRegistrationEnabled(config.registrationEnabled === true)
        setBetaConfig({
          premium: config.premium === true,
          applications: config.applications === true,
          betaMode: config.betaMode,
          privacy: config.privacy,
          publicSignup:
            legalDocuments.en.review || legalDocuments.es.review
              ? null
              : resolvePublicSignup(config.publicRegistrationDocuments),
        })
        subscription = supabase.auth.onAuthStateChange((event, nextSession) => {
          if (!active) return
          const token = redirectRef.current.token
          if (
            nextSession &&
            (event === 'PASSWORD_RECOVERY' || (token && token === nextSession.access_token))
          ) {
            setRecovering(true)
            setRecoveryUpdated(false)
            setLinkError('')
            redirectRef.current.token = null
          } else if (event === 'INITIAL_SESSION' && token) {
            // Do not change another already-signed-in account's password if a
            // recovery link was invalid or could not establish its session.
            redirectRef.current.token = null
            setLinkError('This recovery link could not be verified. Request a new reset link.')
          }
          if (event === 'SIGNED_OUT') {
            setRecovering(false)
            setRecoveryUpdated(false)
          }
          setSession(nextSession)
          setInitializing(false)
        }).data.subscription
      })
      .catch((error) => {
        if (active) {
          setSetupError(error.message || 'Unable to configure authentication.')
          setInitializing(false)
        }
      })
    return () => {
      active = false
      subscription?.unsubscribe()
    }
  }, [setupAttempt])

  // Resolve the profile for the active identity and ignore results from an obsolete session.
  const userId = session?.user?.id
  const currentProfile =
    profileState && profileState.userId === userId && profileState.attempt === accountAttempt
      ? profileState
      : null
  const account = currentProfile?.account || null
  const accountError = currentProfile?.error || ''
  useEffect(() => {
    if (!userId || recovering || linkError) return
    let active = true
    const controller = new AbortController()
    apiFetch('/api/account', { signal: controller.signal })
      .then(async (res) => {
        const data = await res.json()
        if (!res.ok) throw new Error(data.message || 'Unable to load your account.')
        if (data.id !== userId) throw new Error('Account identity did not match.')
        if (active) setProfileState({ userId, attempt: accountAttempt, account: data })
      })
      .catch((err) => {
        if (active && err.name !== 'AbortError')
          setProfileState({
            userId,
            attempt: accountAttempt,
            error: err.message || 'Unable to load your account.',
          })
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [userId, recovering, linkError, accountAttempt])

  // Persist the current acknowledgement through the protected API before unlocking research.
  async function acceptRiskDisclosure() {
    const response = await apiFetch('/api/account/risk-disclosure', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version: RISK_DISCLOSURE_VERSION, accepted: true, accountId: userId }),
    })
    let data
    try {
      data = await response.json()
    } catch {
      throw new Error('Unable to verify your acknowledgement. Please try again.')
    }
    if (!response.ok) throw new Error(data.message || 'Unable to save your acknowledgement.')
    if (data.id !== userId || !hasAcceptedRiskDisclosure(data.riskDisclosure))
      throw new Error('Unable to verify your acknowledgement. Please sign in again.')
    setProfileState((previous) =>
      previous?.userId === userId && previous.attempt === accountAttempt
        ? { ...previous, account: data }
        : previous,
    )
  }
  async function logout() {
    setLogoutError('')
    try {
      const { error } = await client.auth.signOut({ scope: 'local' })
      if (error) throw error
      setProfileState(null)
      setSession(null)
      setRecovering(false)
      setRecoveryUpdated(false)
      setLinkError('')
    } catch {
      setLogoutError('Sign out failed. Please try again.')
    }
  }

  // Render the current setup, recovery, identity or acknowledgement state in priority order.
  if (initializing)
    return (
      <Shell>
        <p role="status" className="py-8 text-center text-sm text-neutral-400">
          {t('Connecting to authentication…')}
        </p>
      </Shell>
    )
  if (setupError)
    return (
      <Shell>
        <h2 className="text-xl font-bold">{t('Account setup required')}</h2>
        <p role="alert" className="mt-3 text-sm text-neutral-400">
          {errorText(setupError)}
        </p>
        <p className="mt-3 text-sm text-neutral-400">
          {t(
            'Create a Supabase project and configure the public project URL and publishable key in',
          ) + ' '}
          <code>server/.env</code>.
        </p>
        <button
          onClick={() => {
            setInitializing(true)
            setSetupError('')
            setSetupAttempt((n) => n + 1)
          }}
          type="button"
          className={'mt-5 ' + actionClass}
        >
          {t('Retry connection')}
        </button>
      </Shell>
    )
  if (linkError && session)
    return (
      <Shell>
        <h2 className="text-xl font-bold">{t('Email link unavailable')}</h2>
        <p role="alert" className="mt-3 text-sm text-neutral-400">
          {errorText(linkError)}
        </p>
        <button type="button" onClick={logout} className={'mt-5 ' + actionClass}>
          {t('Sign out and request a new link')}
        </button>
        <button
          type="button"
          onClick={() => setLinkError('')}
          className="mt-3 w-full text-center text-sm text-neutral-400"
        >
          {t('Continue to dashboard')}
        </button>
        {logoutError && (
          <p role="alert" className="mt-2 text-xs text-rose-300">
            {errorText(logoutError)}
          </p>
        )}
      </Shell>
    )
  if (recoveryUpdated && session)
    return (
      <Shell>
        <h2 className="text-xl font-bold text-brand-emerald-soft">{t('Password updated')}</h2>
        <p role="status" className="mt-3 text-sm text-neutral-300">
          {t('Your new password is saved. Sign out and sign back in to verify it.')}
        </p>
        <button type="button" onClick={logout} className={'mt-5 ' + actionClass}>
          {t('Return to sign in')}
        </button>
        {logoutError && (
          <p role="alert" className="mt-2 text-xs text-rose-300">
            {errorText(logoutError)}
          </p>
        )}
      </Shell>
    )
  if (recovering && session)
    return (
      <AuthForm
        key="recover"
        client={client}
        applications={betaConfig?.applications}
        premium={betaConfig?.premium}
        betaMode={betaConfig?.betaMode}
        privacy={betaConfig?.privacy}
        recovering
        recoveryEmail={session.user.email}
        onRecoveryDone={() => {
          setRecoveryUpdated(true)
          setLoginNotice('Password updated. Sign in with your new password.')
        }}
      />
    )
  if (!session)
    return (
      <AuthForm
        key="signin"
        groupInvite={
          betaConfig?.applications && registrationEnabled && !loginNotice ? groupInvite : ''
        }
        client={client}
        applications={betaConfig?.applications}
        premium={betaConfig?.premium}
        betaMode={betaConfig?.betaMode}
        privacy={betaConfig?.privacy}
        registrationEnabled={registrationEnabled}
        publicSignup={betaConfig?.publicSignup}
        initialError={linkError}
        initialNotice={loginNotice}
        onLoginComplete={() => {
          setLoginNotice('')
          setLinkError('')
        }}
      />
    )
  if (account?.id !== userId)
    return (
      <Shell>
        <h2 className="text-xl font-bold">
          {accountError ===
          'Your email is verified. We will email you when your beta access is approved.'
            ? t('Pending approval')
            : accountError
              ? t('Unable to load your account')
              : t('Loading your account')}
        </h2>
        <p role="status" className="mt-3 text-sm text-neutral-400">
          {accountError ? errorText(accountError) : t('Verifying your session and profile…')}
        </p>
        {accountError && (
          <button
            type="button"
            onClick={() => setAccountAttempt((n) => n + 1)}
            className={'mt-5 ' + actionClass}
          >
            {t('Retry')}
          </button>
        )}
        <button type="button" onClick={logout} className="mt-4 text-sm text-brand-emerald-soft">
          {t('Sign out')}
        </button>
        {logoutError && (
          <p role="alert" className="mt-2 text-xs text-rose-300">
            {errorText(logoutError)}
          </p>
        )}
      </Shell>
    )
  if (!hasAcceptedRiskDisclosure(account.riskDisclosure))
    return (
      <Shell wide>
        <RiskDisclosureGate
          key={userId}
          account={account}
          onAccept={acceptRiskDisclosure}
          onDecline={logout}
          logoutError={logoutError}
        />
        <div className="mt-4">
          <BetaPrivacy privacy={betaConfig?.privacy} />
        </div>
      </Shell>
    )
  const props = {
    account,
    privacy: betaConfig?.privacy,
    onSignOut: logout,
    logoutError,
    onProfileSaved: (profile) =>
      setProfileState((previous) =>
        previous?.userId === userId && previous.account
          ? { ...previous, account: { ...previous.account, ...profile } }
          : previous,
      ),
  }
  if (!account.premium) return children(props)
  return (
    <PremiumGate key={userId} {...props} renderLocked={(content) => <Shell wide>{content}</Shell>}>
      {(plan) => children({ ...props, account: { ...account, premium: plan } })}
    </PremiumGate>
  )
}
