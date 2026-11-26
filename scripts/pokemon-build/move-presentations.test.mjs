import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildPresentation, generate } from './move-presentations.mjs'

const raw = (id) => JSON.parse(readFileSync(new URL(`../../.superpowers/pokeapi-build/move/${id}.json`, import.meta.url)))

test('canonical move categories preserve mixed effects and probabilities', () => {
  for (const [id, cls, tags] of [
    ['headbutt', 'physical', ['damage', 'status']],
    ['psychic', 'special', ['damage', 'debuff']],
    ['swords-dance', 'status', ['buff']],
    ['growl', 'status', ['debuff']],
    ['recover', 'status', ['heal']],
    ['reflect', 'status', ['protect']],
    ['rain-dance', 'status', ['field']],
    ['u-turn', 'physical', ['damage']],
    ['yawn', 'status', ['status']],
    ['stealth-rock', 'status', ['field']],
  ]) {
    const p = buildPresentation(raw(id))
    assert.equal(p.class, cls, id)
    for (const tag of tags) assert.ok(p.effects.includes(tag), `${id}: ${tag}`)
    assert.ok(p.descriptionVi.length > 15, `${id} too short: ${p.descriptionVi}`)
    assert.ok(!/Chưa có bản mô tả đầy đủ|Chưa có mô tả tiếng Việt/.test(p.descriptionVi), `${id} fell back to incomplete placeholder`)
  }
  assert.match(buildPresentation(raw('headbutt')).descriptionVi, /30%/)
  assert.match(buildPresentation(raw('psychic')).descriptionVi, /10%/)
  assert.match(buildPresentation(raw('yawn')).descriptionVi, /ngủ/)
})

test('reviewed special prose preserves drawbacks, self target and conditions', () => {
  assert.match(buildPresentation(raw('close-combat')).descriptionVi, /của bản thân/)
  assert.match(buildPresentation(raw('fling')).descriptionVi, /vật phẩm/)
})

test('all 797 cached moves generate complete Vietnamese descriptions with no placeholders or untranslated English clauses', () => {
  const catalogue = generate('.superpowers/pokeapi-build/move', '/tmp/test-move-presentations.json')
  const entries = Object.entries(catalogue)
  assert.ok(entries.length >= 797)
  const bad = []
  for (const [id, p] of entries) {
    if (!p.descriptionVi || /Chưa có (bản mô tả đầy đủ|mô tả tiếng Việt)/.test(p.descriptionVi)) bad.push(`${id}: placeholder`)
    if (p.class !== 'status' && p.descriptionVi.trim() === (p.class === 'physical' ? 'Gây sát thương vật lý.' : 'Gây sát thương đặc biệt.')) bad.push(`${id}: missing shortDesc translation`)
    if (/\b(the target|the user|chance to|adjacent|recoil|stat stage|lowers|raises|heals|inflicts|unless|until)\b/i.test(p.descriptionVi)) {
      bad.push(`${id}: english -> ${p.descriptionVi}`)
    }
  }
  assert.deepEqual(bad.slice(0, 20), [], `Found ${bad.length} bad entries`)
})
