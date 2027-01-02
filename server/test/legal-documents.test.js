import assert from 'node:assert/strict'
import { test } from 'node:test'
import { legalDocuments } from '../../src/lib/legal-documents.js'

test('all four legal drafts are explicitly marked and bilingual', () => {
  const keys = ['privacy', 'terms', 'risk', 'storage']
  for (const language of ['en', 'es']) {
    const copy = legalDocuments[language]
    assert.match(copy.review, language === 'en' ? /not yet approved or in force/ : /aún no aprobado ni vigente/)
    for (const key of keys) {
      assert(copy[key].title.length > 0)
      assert(copy[key].sections.length >= 2)
      assert.equal(copy[key].sections.length, legalDocuments.en[key].sections.length)
      for (const section of copy[key].sections) {
        assert.equal(section.length, 2)
        assert(section.every((text) => typeof text === 'string' && text.trim().length > 0))
      }
    }
    assert(copy.risk.sections.some(([, body]) => body.includes('2024')))
    assert(copy.storage.sections.some(([, body]) => body.includes('TradingView')))
  }
})
