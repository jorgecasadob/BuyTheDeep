import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import { versions } from '../../src/lib/signup.js'
import { translate } from '../../src/lib/i18n.js'

test('New registration receipts require the same document versions as the client', () => {
  const sql = readFileSync(new URL('../../supabase/007_beta_privacy.sql', import.meta.url), 'utf8')
  assert.deepEqual(JSON.parse(sql.match(/docs is distinct from '([^']+)'/)[1]), versions)
  assert.doesNotMatch(sql, /(?:update|delete from) buy_admin\.signup_receipts/i)
})

test('Email applicants and invited users see the retention rule in both languages', async () => {
  const server = await createServer({
    server: { middlewareMode: true, watch: null, ws: false },
    appType: 'custom',
  })
  try {
    const { LanguageContext } = await server.ssrLoadModule('/src/lib/language-context.js')
    const { default: Agreements } = await server.ssrLoadModule(
      '/src/components/SignupAgreements.jsx',
    )
    for (const language of ['en', 'es']) {
      const value = { language, t: (key, vars) => translate(language, key, vars) }
      for (const requesting of [true, false]) {
        const privacy = { controller: 'Test', contact: 'test@example.com', mailProvider: 'Brevo' }
        const html = renderToStaticMarkup(
          h(
            LanguageContext.Provider,
            { value },
            h(Agreements, { privacy, requesting, checked: {} }),
          ),
        )
        assert.ok(html.includes('v' + versions.policies))
        assert.ok(html.includes(language === 'es' ? '30 días' : '30 days'))
        if (!requesting) {
          assert.ok(html.includes(language === 'es' ? '90 días' : '90 days'))
          assert.ok(
            html.includes(
              language === 'es'
                ? 'porcentaje de rentabilidad objetivo'
                : 'target return percentage',
            ),
          )
        }
      }
    }
  } finally {
    await server.close()
  }
})
