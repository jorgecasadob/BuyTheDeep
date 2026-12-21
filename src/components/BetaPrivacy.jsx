/**
 * Beta privacy notice
 *
 * Displays the configured data controller, contact, processing purposes and user rights. The
 * notice is supplied by the reviewed beta configuration.
 */

import { useLanguage } from '../lib/language-context.js'
export default function BetaPrivacy({ privacy, expanded = false }) {
  const { t } = useLanguage()
  if (!privacy) return null
  const Container = expanded ? 'div' : 'details'
  return (
    <Container className="rounded-lg border border-brand-line p-3 text-left">
      {!expanded && (
        <summary className="cursor-pointer text-xs font-semibold text-neutral-300 hover:text-neutral-100">
          {t('Beta privacy and your data')}
        </summary>
      )}
      <div className="mt-3 space-y-3 text-xs leading-relaxed text-neutral-300">
        <p>
          <strong className="text-neutral-100">{t('Data controller:')}</strong> {privacy.controller}
          {t('. Contact:') + ' '}
          <a
            className="break-all text-brand-emerald-soft underline"
            href={'mailto:' + privacy.contact}
          >
            {privacy.contact}
          </a>
          .
        </p>
        <p>
          <strong className="text-neutral-100">{t('Account and security.')}</strong>
          {' ' +
            t(
              'We use the invited email address, name, username, self-reported age and country, account ID, authentication details and risk acknowledgement to administer the requested private beta, keep it secure and restrict access to adults. This information is needed to provide and protect the service.',
            )}
        </p>
        <p>
          <strong className="text-neutral-100">{t('Optional information.')}</strong>
          {' ' +
            t(
              'Sex is optional. We use it for internal audience statistics and you can remove or change it in Account settings. Your Trading Log stores the ticker, dates, source, position type, any target return percentage you set and the outcome you report. We do not collect investment amounts or broker credentials. Use fictional practice positions during the beta. You can delete entries and change optional actual-outcome sharing. No practice positions are included in those outcome statistics. We do not sell personal data or use advertising trackers during this beta.',
            )}
        </p>
        <p>
          <strong className="text-neutral-100">{t('Legal bases and providers.')}</strong>
          {' ' +
            t(
              'Account and journal processing supports the requested beta service; security and invitation checks serve the legitimate interest in preventing misuse. Optional sex and outcome sharing are based on your voluntary choice, which you may withdraw. Supabase provides authentication and the database, Render hosts the app, and',
            ) +
            ' '}
          {privacy.mailProvider}
          {' ' +
            t(
              'delivers authentication emails. These providers process data to operate the service; international processing details and safeguards are available from the controller. Necessary browser storage maintains your login.',
            )}
          {' ' + t('Your language and appearance choices are stored on this device.')}
        </p>
        <p>
          <strong className="text-neutral-100">{t('Retention.')}</strong>
          {' ' +
            t(
              'For in-app applications, Supabase stores your pending account. The reviewer sees your name and verified email. Brevo sends your welcome email in your chosen language after approval. We delete declined or withdrawn applications and pending accounts within 30 days of that decision.',
            )}
          {' ' +
            t(
              'If we decline your beta request or you withdraw it, we delete the application email and our related correspondence within 30 days of the decision or withdrawal.',
            )}
          {' ' +
            t(
              'The controller will review and delete or irreversibly anonymise beta personal data within 90 days after the beta ends, except where continued retention is required by law or you agree to continue using a later service. Account deletion requests can be made earlier.',
            )}
        </p>
        <p>
          <strong className="text-neutral-100">{t('Your rights.')}</strong>
          {' ' +
            t(
              'You can request access, correction, erasure, restriction or portability of your data, object to relevant processing, or withdraw optional permissions by contacting the controller. You may also complain to your local data protection authority; in Spain, the',
            ) +
            ' '}
          <a
            href="https://www.aepd.es/"
            className="text-brand-emerald-soft underline"
            target="_blank"
            rel="noreferrer"
          >
            AEPD
          </a>
          {t('. Participation is voluntary.')}
        </p>
      </div>
    </Container>
  )
}
