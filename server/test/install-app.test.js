import test from 'node:test'
import assert from 'node:assert/strict'
import { createInstallController } from '../../src/lib/install-app.js'

function browser({ ios = false, standalone = false } = {}) {
  const target = new EventTarget()
  const media = new EventTarget()
  media.matches = standalone
  target.matchMedia = () => media
  target.navigator = {
    userAgent: ios ? 'iPhone' : 'Chrome',
    platform: ios ? 'iPhone' : 'Linux',
    maxTouchPoints: ios ? 5 : 0,
    standalone,
  }
  return target
}

test('show native install only after browser event; prompt is used once', async () => {
  const win = browser()
  const controller = createInstallController(win)
  assert.equal(controller.getSnapshot(), 'unavailable')
  const changes = []
  const unsubscribe = controller.subscribe(() => changes.push(controller.getSnapshot()))
  let calls = 0
  const event = new Event('beforeinstallprompt', { cancelable: true })
  event.prompt = async () => {
    calls += 1
    return { outcome: 'dismissed' }
  }
  win.dispatchEvent(event)
  assert.equal(event.defaultPrevented, true)
  assert.equal(controller.getSnapshot(), 'native')
  assert.equal(await controller.install(), 'dismissed')
  assert.equal(await controller.install(), 'unavailable')
  assert.equal(calls, 1)
  assert.deepEqual(changes, ['native', 'unavailable'])
  unsubscribe()
})

test('Safari instructions on iOS; installed apps suppress promotion', () => {
  const win = browser({ ios: true })
  const controller = createInstallController(win)
  assert.equal(controller.getSnapshot(), 'ios')
  win.dispatchEvent(new Event('appinstalled'))
  assert.equal(controller.getSnapshot(), 'installed')
  assert.equal(
    createInstallController(browser({ ios: true, standalone: true })).getSnapshot(),
    'installed',
  )
})

test('failed native prompt falls back without reusing event', async () => {
  const win = browser()
  const controller = createInstallController(win)
  const event = new Event('beforeinstallprompt', { cancelable: true })
  event.prompt = async () => {
    throw new Error('not available')
  }
  win.dispatchEvent(event)
  assert.equal(await controller.install(), 'unavailable')
  assert.equal(controller.getSnapshot(), 'unavailable')
})
