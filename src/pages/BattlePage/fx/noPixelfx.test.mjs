import test from 'node:test'
import assert from 'node:assert/strict'
import { execSync } from 'node:child_process'
import { existsSync } from 'node:fs'

test('nothing imports pixelfx any more', () => {
  const root = new URL('..', import.meta.url).pathname
  const hits = execSync(`grep -rlE "pixelfx|FxCanvas|fx/pixel|registry\\.mjs|weatherFx" ${root} --include=*.mjs --include=*.tsx || true`, { encoding: 'utf8' }).split('\n').filter((f) => f && !f.endsWith('noPixelfx.test.mjs'))
  assert.deepEqual(hits, [])
  for (const gone of ['ui/FxCanvas.tsx', 'fx/pixel.mjs', 'fx/registry.mjs', 'fx/vendor', 'arena/weatherFx.mjs']) assert.equal(existsSync(new URL(`../${gone}`, import.meta.url)), false, gone)
})
