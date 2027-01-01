/** Browser install flow: one prompt per event, no service-worker or account-data caching. */
export function createInstallController(browser) {
  const media = browser.matchMedia('(display-mode: standalone)')
  const { navigator } = browser
  const ios =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  let prompt = null
  let installed = false
  let snapshot
  const listeners = new Set()

  function publish() {
    const next =
      installed || media.matches || navigator.standalone
        ? 'installed'
        : prompt
          ? 'native'
          : ios
            ? 'ios'
            : 'unavailable'
    if (snapshot === next) return
    snapshot = next
    for (const listener of listeners) listener()
  }

  browser.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    prompt = event
    publish()
  })
  browser.addEventListener('appinstalled', () => {
    installed = true
    prompt = null
    publish()
  })
  media.addEventListener('change', publish)
  publish()

  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    getSnapshot: () => snapshot,
    async install() {
      if (!prompt || snapshot !== 'native') return 'unavailable'
      const event = prompt
      prompt = null
      try {
        // Invoke within the user's click before awaiting anything.
        const result = await event.prompt()
        return (result || (await event.userChoice)).outcome
      } catch {
        return 'unavailable'
      } finally {
        publish()
      }
    },
  }
}
