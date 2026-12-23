import assert from 'node:assert/strict'
import test from 'node:test'
import { choose, isLanguage } from '../portal/src/language.ts'

test('language codes are BCP 47 tags in their usual form', () => {
  for (const tag of ['en', 'pl', 'pt-BR', 'zh-Hant', 'csb']) assert.ok(isLanguage(tag), tag)
  for (const tag of ['english', 'EN', 'pt-br', 'pt_BR', '', 'x', 5, null]) assert.equal(isLanguage(tag), false, String(tag))
})

test('the same language goes first, then a variant in the same script', () => {
  assert.equal(choose(['pl', 'en'], ['en', 'pl']), 'pl')
  assert.equal(choose(['en-GB', 'en'], ['pl', 'en']), 'en')
  assert.equal(choose(['pt-PT', 'en'], ['en', 'pt-BR']), 'pt-BR')
  assert.equal(choose(['zh-Hant', 'en'], ['zh-Hans', 'en']), 'en')
  assert.equal(choose(['zh-TW', 'en'], ['en', 'zh-Hans', 'zh-Hant']), 'zh-Hant')
  assert.equal(choose(['de', 'en'], ['pl', 'uk']), 'pl')
  assert.equal(choose(['nonsense!', 'pl'], ['pl']), 'pl')
  assert.equal(choose(['de'], []), undefined)
})
