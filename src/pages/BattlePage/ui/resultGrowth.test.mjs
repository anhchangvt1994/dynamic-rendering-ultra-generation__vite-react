import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8')

test('GameSheet requests finishTicket rewards on win, loss, and draw', () => {
  const gs = read('./GameSheet.tsx')
  assert.ok(!/if \(over\.winner !== 0 \|\| !pending\) return/.test(gs), 'must not skip rewards on loss/draw')
  assert.match(gs, /if \(!pending\) return/)
})

test('ResultCard renders EXP, TP, level-up, and 10% loss note for both wins and losses', () => {
  const rc = read('./ResultCard.tsx')
  assert.match(rc, /bt-growth/)
  assert.match(rc, /10% EXP/)
  assert.match(rc, /levelAfter > m\.levelBefore/)
  assert.match(rc, /<Growth\b/)
  assert.match(rc, /bt-gr-ev/)
})

test('MiniGameHost displays +TP alongside +exp when buddy wins', () => {
  const host = read('../../MiniGamePage/MiniGameHost.tsx')
  const hook = read('../../MiniGamePage/useMiniGame.ts')
  assert.match(host, /outcome\.tp/)
  assert.match(hook, /tp\?:\s*number/)
})
