import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

test('nothing imports pixelfx any more', () => {
  const hits = []
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(file)
      else if (/\.(mjs|tsx)$/.test(entry.name) && entry.name !== 'noPixelfx.test.mjs' && /pixelfx|FxCanvas|fx\/pixel|registry\.mjs|weatherFx/.test(readFileSync(file, 'utf8'))) hits.push(file)
    }
  }
  walk(fileURLToPath(new URL('..', import.meta.url)))
  assert.deepEqual(hits, [])
  for (const gone of ['ui/FxCanvas.tsx', 'fx/pixel.mjs', 'fx/registry.mjs', 'fx/vendor', 'arena/weatherFx.mjs']) assert.equal(existsSync(new URL(`../${gone}`, import.meta.url)), false, gone)
})
