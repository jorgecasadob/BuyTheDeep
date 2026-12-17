/**
 * Hosted beta configuration
 *
 * Normalises reviewed privacy settings and validates the owner and invited-access configuration.
 * Missing required settings prevent invited-mode startup.
 */

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const contactPattern = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

// Public contact details, never credentials. The review flag is an operator
// release checkpoint, not a claim that the software certifies compliance.
export function readBetaPrivacy(env = process.env) {
  return normalizeBetaPrivacy({
    controller: env.BETA_PRIVACY_CONTROLLER,
    contact: env.BETA_PRIVACY_EMAIL,
    mailProvider: env.BETA_MAIL_PROVIDER,
    reviewed: env.BETA_PRIVACY_REVIEWED === 'true',
  })
}

export function normalizeBetaPrivacy(input) {
  if (input?.reviewed !== true) return null
  const controller = String(input.controller || '').trim()
  const contact = String(input.contact || '').trim()
  const mailProvider = String(input.mailProvider || '').trim()
  if (
    !controller ||
    controller.length > 150 ||
    !mailProvider ||
    mailProvider.length > 100 ||
    !contactPattern.test(contact) ||
    contact.length > 254
  )
    return null
  return { controller, contact, mailProvider }
}

export function hostedBetaConfig({ auth, ownerEmail, ownerId, betaMode = 'owner', privacy }) {
  ownerEmail = String(ownerEmail || '')
    .trim()
    .toLowerCase()
  ownerId = String(ownerId || '')
    .trim()
    .toLowerCase()
  if (!['owner', 'invited'].includes(betaMode))
    throw new Error('BETA_ACCESS_MODE must be owner or invited.')
  const validOwner = ownerId ? uuidPattern.test(ownerId) : emailPattern.test(ownerEmail)
  if (!validOwner || !auth.publicConfig.configured) {
    throw new Error(
      'Hosted demo requires Supabase configuration and a valid BETA_OWNER_ID or BETA_OWNER_EMAIL.',
    )
  }
  const invited = betaMode === 'invited'
  const notice = invited ? normalizeBetaPrivacy(privacy) : null
  if (
    invited &&
    (!uuidPattern.test(ownerId) ||
      !notice ||
      typeof auth.isBetaMember !== 'function' ||
      typeof auth.betaSignupReady !== 'function')
  ) {
    throw new Error(
      'Invited beta requires a stable BETA_OWNER_ID, reviewed privacy/contact configuration and database invitation checks.',
    )
  }
  return {
    invited,
    privacy: notice,
    ownerId,
    isOwner: (account) =>
      ownerId ? account.id.toLowerCase() === ownerId : account.email.toLowerCase() === ownerEmail,
  }
}
