/**
 * Customer support
 *
 * Offers account help, bug reports and feedback through preaddressed email drafts. No support
 * ticket data is sent or stored by the application.
 */

import { InstagramLink, XLink } from './SupportLink.jsx'
import EmailOptions from './EmailOptions.jsx'
import { useLanguage } from '../lib/language-context.js'
import { SUPPORT_EMAIL, supportMailto } from '../lib/support.js'

// Support card links to an email draft; the user reviews and sends it from their own email app.
function SupportOption({ title, description, label, href }) {
  return (
    <article className="flex min-w-0 flex-col rounded-2xl border border-brand-line bg-brand-panel p-5 sm:p-6">
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="mt-3 flex-1 text-sm leading-relaxed text-neutral-300">{description}</p>
      <details className="mt-5">
        <summary className="cursor-pointer py-3 text-sm font-semibold text-brand-emerald-soft">
          {label}
        </summary>
        <EmailOptions key={href} href={href} />
      </details>
    </article>
  )
}

// Use a plain link so WhatsApp only receives the template when the visitor opens it.
function WhatsAppFeedback({ number }) {
  const { t } = useLanguage()
  if (!number || !/^[1-9][0-9]{7,14}$/.test(number)) return null
  const draft = [
    t("Hi George! 👋 I'm testing Buy The Deep."),
    t('📱 Device and browser:'),
    t('💬 Feedback:'),
    t('💡 Suggested improvement:'),
  ].join('\n\n')

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-brand-line pt-4">
      <div className="min-w-0">
        <h3 className="font-semibold">WhatsApp</h3>
        <p className="text-sm text-brand-muted">
          {t('Edit the draft and send your feedback privately to George.')}
        </p>
      </div>
      <a
        href={'https://wa.me/' + number + '?text=' + encodeURIComponent(draft)}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 max-w-full items-center gap-2 text-sm font-semibold text-brand-emerald-soft underline underline-offset-4"
      >
        <svg
          aria-hidden="true"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        >
          <path d="M3 21l1.4-5A9.4 9.4 0 1 1 8 19.6Z" />
          <path
            stroke="none"
            fill="currentColor"
            d="M8.2 7.1c.3-.3.6-.3 1-.3h.4c.3 0 .4.1.6.5l1 2.3c.1.3 0 .5-.2.8l-.8 1c-.2.2-.1.4 0 .6.9 1.5 2 2.3 3.4 2.9.3.1.5.1.7-.2l1-1.3c.2-.3.4-.3.7-.2l2.2 1.1c.3.2.3.4.3.6-.1 1.8-1.7 2.6-3.1 2.4-3.2-.5-6.1-3.2-7.5-5.7-1-1.8-.9-3.4.3-4.5Z"
          />
        </svg>
        {t('Share feedback on WhatsApp')} <span aria-hidden="true">↗</span>
      </a>
    </div>
  )
}

export default function Support({ onNavigate, whatsappNumber, locked = false }) {
  const { t, language } = useLanguage()
  const help = supportMailto(t('Account help'), t('Tell us how we can help:'))
  const issue = supportMailto(
    t('Bug report'),
    [
      t('What were you trying to do?'),
      t('What happened?'),
      t('Device and browser (optional):'),
    ].join('\n\n'),
  )
  const suggestion = supportMailto(
    t('Suggestion or feedback'),
    t('What would you like to see improved?'),
  )
  return (
    <div className="mt-6 space-y-6">
      <section
        aria-labelledby="support-heading"
        className="rounded-2xl border border-brand-gold/30 bg-linear-to-br from-brand-panel to-brand-intro-end p-5 shadow-brand-intro sm:p-7"
      >
        <h2
          id="support-heading"
          className="text-2xl font-bold tracking-tight text-brand-emerald-soft"
        >
          {t("We're here to help.")}
        </h2>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-neutral-200">
          {t(
            "Questions about your account, trouble using a feature, or an idea to make Buy the Deep better? We'd love to hear from you.",
          )}
        </p>
        <details className="mt-3 max-w-sm">
          <summary className="cursor-pointer break-all py-3 text-sm font-semibold text-brand-gold-soft underline underline-offset-4">
            {SUPPORT_EMAIL}
          </summary>
          <EmailOptions key={help} href={help} />
        </details>
        <p className="mt-1 text-xs leading-relaxed text-brand-muted">
          {t(
            'Choose the address or a topic below to open a draft or copy the message. You decide when to send it.',
          )}
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-brand-line pt-4">
          <div className="min-w-0">
            <h3 className="font-semibold">Instagram</h3>
            <p className="text-sm text-brand-muted">
              {language === 'es'
                ? 'Sigue a Caroni Trading. Para consultas sobre tu cuenta, escríbenos por correo.'
                : 'Follow Caroni Trading. For help with your account, email us.'}
            </p>
          </div>
          <InstagramLink />
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-brand-line pt-4">
          <h3 className="font-semibold">{t('Follow us on X')}</h3>
          <XLink />
        </div>
        <WhatsAppFeedback number={whatsappNumber} />
      </section>
      <section aria-labelledby="support-topics">
        <h2 id="support-topics" className="text-xl font-semibold">
          {t('What can we help with?')}
        </h2>
        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          <SupportOption
            title={t('Account help')}
            description={t(
              'Get help with signing in, registration, password recovery or using your account.',
            )}
            label={t('Email support')}
            href={help}
          />
          <SupportOption
            title={t('Report a problem')}
            description={t(
              'Tell us what went wrong, which screen you were using and how to reproduce the issue.',
            )}
            label={t('Report a bug')}
            href={issue}
          />
          <SupportOption
            title={t('Suggestions and feedback')}
            description={t(
              'Share what you like, what could be clearer or which features you would like us to build next.',
            )}
            label={t('Send feedback')}
            href={suggestion}
          />
        </div>
      </section>
      {!locked && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-brand-line bg-brand-panel p-5">
          <div className="min-w-0">
            <h2 className="font-semibold">{t('Not sure where to start?')}</h2>
            <p className="mt-1 text-sm text-neutral-400">
              {t('Our user guide explains the strategy and how to use each view.')}
            </p>
          </div>
          <button
            type="button"
            className="glass-secondary min-h-11 px-4 py-2 text-sm font-semibold text-brand-emerald-soft"
            onClick={() => onNavigate('guide')}
          >
            {t('Read the user guide')}
          </button>
        </section>
      )}
      <p className="text-xs leading-relaxed text-brand-muted">
        {t(
          'Please never send passwords, verification codes, API keys or sensitive financial information. Support is for the app, not individual investment recommendations.',
        )}
      </p>
    </div>
  )
}
