/**
 * Account settings
 *
 * Edits the signed-in user’s profile and requests a verified email change. Session identity is
 * checked before profile writes.
 */

import { useLanguage } from '../lib/language-context.js'
import { useState } from 'react'
import { getAuthClient } from '../lib/auth-client.js'
import { profileFields, validatedEmail } from '../lib/account.js'
import CountrySelect from './CountrySelect.jsx'
import SexSelect from './SexSelect.jsx'
import BillingSandbox from './BillingSandbox.jsx'

const inputClass =
  'mt-1.5 w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-3 text-sm text-neutral-100 outline-none focus:border-brand-emerald-soft disabled:opacity-50'
const actionClass = 'min-h-11 glass-primary px-4 py-2.5 text-sm font-bold disabled:opacity-50'

function Input({ id, label, ...props }) {
  return (
    <label htmlFor={id} className="block text-xs font-medium text-neutral-300">
      {label}
      <input id={id} className={inputClass} {...props} />
    </label>
  )
}

function editFields(account) {
  return {
    firstName: account.firstName || '',
    lastName: account.lastName || '',
    username: account.username || '',
    age: String(account.age ?? ''),
    countryCode: account.countryCode || '',
    sex: account.sex || '',
  }
}

async function ownClient(id) {
  const client = await getAuthClient()
  const { data, error } = await client.auth.getSession()
  if (error || data?.session?.user?.id !== id) throw new Error('Your session changed.')
  return client
}

export default function AccountSettings({ account, onProfileSaved }) {
  const { t, errorText } = useLanguage()
  const [form, setForm] = useState(() => editFields(account))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [email, setEmail] = useState('')
  const [emailBusy, setEmailBusy] = useState(false)
  const [emailError, setEmailError] = useState('')
  const [emailNotice, setEmailNotice] = useState('')
  const canChangeEmail = account.emailChangeEnabled !== false
  function change(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }))
    setNotice('')
    setError('')
  }
  // Validate and save profile fields for the verified session.
  async function saveProfile(event) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      let fields
      try {
        fields = profileFields(form)
      } catch (err) {
        setError(err.message)
        return
      }
      const client = await ownClient(account.id)
      const { data, error: err } = await client
        .from('profiles')
        .update(fields)
        .eq('id', account.id)
        .select('id,first_name,last_name,username,age,country_code,sex')
        .single()
      if (err?.code === '23505') {
        setError('This username is already taken. Choose another.')
        return
      }
      if (err || data?.id !== account.id) throw new Error('Profile not saved.')
      const profile = {
        firstName: data.first_name,
        lastName: data.last_name,
        username: data.username,
        age: data.age,
        countryCode: data.country_code,
        sex: data.sex,
      }
      onProfileSaved?.(profile)
      setForm(editFields(profile))
      setNotice('Your profile has been saved.')
    } catch {
      setError('Unable to save your profile. Please try again.')
    } finally {
      setBusy(false)
    }
  }
  // Start the email-change confirmation flow; the authentication provider verifies ownership.
  async function changeEmail(event) {
    event.preventDefault()
    if (!canChangeEmail || emailBusy) return
    setEmailBusy(true)
    setEmailError('')
    setEmailNotice('')
    try {
      let address
      try {
        address = validatedEmail(email)
      } catch (err) {
        setEmailError(err.message)
        return
      }
      if (address.toLowerCase() === account.email.toLowerCase()) {
        setEmailError('Enter an email address different from your current one.')
        return
      }
      const client = await ownClient(account.id)
      const { error: err } = await client.auth.updateUser(
        { email: address },
        { emailRedirectTo: window.location.origin },
      )
      if (err) throw err
      setEmail('')
      setEmailNotice(
        'Email change requested. Check both email inboxes and complete all required confirmation links. Then sign out and sign in with the confirmed address.',
      )
    } catch {
      setEmailError('Unable to request the email change. Check the address and try again later.')
    } finally {
      setEmailBusy(false)
    }
  }
  return (
    <div className="mt-6 grid max-w-3xl gap-5">
      {account.billingSandbox === true && <BillingSandbox />}
      <section className="rounded-xl border border-brand-line bg-brand-panel p-5 sm:p-6">
        <h2 className="text-lg font-semibold">{t('Personal information')}</h2>
        <p className="mt-1 text-sm text-neutral-400">
          {t('Update your account and optional audience information.')}
        </p>
        <form className="mt-5 space-y-4" onSubmit={saveProfile}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              id="profile-first"
              label={t('First name')}
              autoComplete="given-name"
              maxLength={60}
              required
              disabled={busy}
              value={form.firstName}
              onChange={(e) => change('firstName', e.target.value)}
            />
            <Input
              id="profile-last"
              label={t('Last name')}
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
              id="profile-username"
              label={t('Username')}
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
              id="profile-age"
              label={t('Age')}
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
          <CountrySelect
            id="profile-country"
            value={form.countryCode}
            onChange={(value) => change('countryCode', value)}
            disabled={busy}
          />
          <SexSelect
            id="profile-sex"
            value={form.sex}
            onChange={(value) => change('sex', value)}
            disabled={busy}
          />
          {error && (
            <p role="alert" className="text-sm text-rose-300">
              {errorText(error)}
            </p>
          )}
          {notice && (
            <p role="status" className="text-sm text-brand-emerald-soft">
              {t(notice)}
            </p>
          )}
          <button type="submit" className={actionClass + ' w-full sm:w-auto'} disabled={busy}>
            {busy ? t('Saving…') : t('Save personal information')}
          </button>
        </form>
      </section>
      <section className="rounded-xl border border-brand-line bg-brand-panel p-5 sm:p-6">
        <h2 className="text-lg font-semibold">{t('Email and security')}</h2>
        <p className="mt-2 text-xs text-neutral-400">{t('Current email address')}</p>
        <p className="mt-1 break-all text-sm font-medium">{account.email}</p>
        {canChangeEmail ? (
          <form className="mt-4 space-y-3" onSubmit={changeEmail}>
            <Input
              id="new-email"
              label={t('New email address')}
              type="email"
              autoComplete="email"
              maxLength={254}
              required
              disabled={emailBusy}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                setEmailNotice('')
                setEmailError('')
              }}
            />
            <p className="text-xs leading-relaxed text-neutral-400">
              {t(
                'Email changes are handled by Supabase Auth and require confirmation. Before changing the owner address, make sure the hosted demo is restricted by your stable account ID.',
              )}
            </p>
            {emailError && (
              <p role="alert" className="text-sm text-rose-300">
                {errorText(emailError)}
              </p>
            )}
            {emailNotice && (
              <p role="status" className="text-sm text-brand-emerald-soft">
                {t(emailNotice)}
              </p>
            )}
            <button
              type="submit"
              className={actionClass + ' w-full sm:w-auto'}
              disabled={emailBusy}
            >
              {emailBusy ? t('Requesting…') : t('Request email change')}
            </button>
          </form>
        ) : (
          <p className="mt-3 rounded-lg border border-amber-900/70 bg-amber-950/30 p-3 text-sm text-amber-200">
            {t(
              'Email changes are temporarily locked because this owner-only deployment uses your email for access. Configure your stable account ID on the server to enable this option without losing access.',
            )}
          </p>
        )}
        <p className="mt-4 text-xs leading-relaxed text-neutral-400">
          {t('To change your password, sign out and use Forgot password on the sign-in screen.')}
        </p>
      </section>
    </div>
  )
}
