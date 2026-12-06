import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { REGIONS } from '../../data/regions.mjs'
import { layoutRegion } from '../../layout.mjs'
import { layoutKanto } from './kantoLayout.mjs'
import { storyLayout } from './storyLayout.mjs'
import { papercraftRegion, paperLayout } from './papercraftRegion.mjs'
import { paperScatter } from './paperScatter.mjs'
const read = file => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'))
test('baked Kanto layout and routes match deterministic source', () => {
  const data = read('./kantoLayout.generated.json')
  const layout = layoutKanto(layoutRegion(REGIONS.find(r => r.id === 'kanto')))
  assert.deepEqual(data.layout, JSON.parse(JSON.stringify(layout)))
  assert.deepEqual(data.story, JSON.parse(JSON.stringify(storyLayout(layout))))
})
test('baked regional layouts and scatter remain in sync with their generators', () => {
  const data = read('./paperLayouts.generated.json')
  for (const r of REGIONS.filter(r => r.id !== 'kanto')) {
    const layout = paperLayout(r, layoutRegion(r))
    assert.deepEqual(data[r.id].layout, JSON.parse(JSON.stringify(layout)), r.id)
    assert.deepEqual(data[r.id].scatter, JSON.parse(JSON.stringify(paperScatter(papercraftRegion(r.id), layout))), r.id)
  }
})
