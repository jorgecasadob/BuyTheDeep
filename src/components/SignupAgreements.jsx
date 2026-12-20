/** Keep each declaration beside the document it covers. Optional analytics stay separate. */
import { useLanguage } from '../lib/language-context.js'
import { RiskDisclosureText } from './RiskDisclosure.jsx'
import BetaPrivacy from './BetaPrivacy.jsx'
import { versions } from '../lib/signup.js'
import { RISK_ACKNOWLEDGEMENT } from '../lib/risk-disclosure.js'

export default function SignupAgreements({
  privacy,
  checked,
  onChange,
  requesting = false,
  readOnly = false,
}) {
  const { t } = useLanguage()
  const documents = [
    [
      'policies',
      t('Company policies and privacy'),
      <>
        <p>
          {t(
            'Keep your login private. Use fictional trades during the beta and never enter broker credentials. Contact support to report misuse or request account deletion.',
          )}
        </p>
        {requesting ? (
          <p>
            {t(
              'Jorge Casado reviews beta requests at caroni.financials@gmail.com. Your email includes the details you enter and your three acknowledgements. Sex is optional. Contact this address to correct or withdraw your request. Never include a password.',
            )}
            {' ' +
              t(
                'If we decline your beta request or you withdraw it, we delete the application email and our related correspondence within 30 days of the decision or withdrawal.',
              )}
          </p>
        ) : (
          <>
            <p>
              {t(
                'We record your account ID, the document versions and the time you acknowledge them. Providing your sex and sharing outcomes are optional and separate.',
              )}
            </p>
            <BetaPrivacy privacy={privacy} expanded />
          </>
        )}
      </>,
      t('I have read the policies and privacy notice.'),
    ],
    [
      'agreement',
      t('User agreement'),
      <p key="agreement">
        {t(
          'This private beta is for adults aged 18 or older. Use your own invitation and accurate account details. Do not share access, automate extraction or redistribute data. Features may change or become unavailable. You are responsible for your decisions. Buy the Deep does not execute trades. Crypto assets can lose their entire value.',
        )}
      </p>,
      t('I am at least 18 and accept the user agreement.'),
    ],
    [
      'risk',
      t('Investment risk disclaimer'),
      <>
        <RiskDisclosureText />
      </>,
      t(RISK_ACKNOWLEDGEMENT),
    ],
  ]
  return (
    <fieldset className="space-y-2 text-sm text-neutral-300">
      <legend className="mb-2 font-semibold">
        {readOnly ? t('Registration documents') : t('Open and acknowledge all three documents')}
      </legend>
      {documents.map(([key, title, content, label]) => (
        <details key={key} className="rounded-xl border border-brand-line p-3">
          <summary className="cursor-pointer font-semibold">
            {title} {checked[key] ? '✓' : ''}
          </summary>
          <div className="mt-3 space-y-3 leading-relaxed">
            <small>v{versions[key]}</small>
            {content}
          </div>
          {!readOnly && (
            <label className="mt-3 flex items-start gap-3 border-t border-brand-line pt-3 font-semibold">
              <input
                type="checkbox"
                className="size-5 shrink-0 accent-emerald-500"
                checked={!!checked[key]}
                onChange={(e) => onChange({ ...checked, [key]: e.target.checked })}
              />
              {label}
            </label>
          )}
        </details>
      ))}
    </fieldset>
  )
}
