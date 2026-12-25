import test from 'node:test'
import assert from 'node:assert/strict'
import { winChanceText } from './winChanceText.mjs'

test('a finished estimate names the event, the horizon and its basis', () => {
  const t = winChanceText({ status: 'done', summary: { samples: 32, wins: 13, timeouts: 1, probability: 13 / 32, percent: 41, low: 26, high: 58 } })
  assert.equal(t.headline, 'Auto thắng khoảng 41% (trong 150 lượt)')
  assert.match(t.note, /32 trận mô phỏng/)
  assert.match(t.note, /Auto mặc định/)
  assert.match(t.note, /chưa được kiểm định/, 'real builds differ from the evaluated ones')
  assert.match(t.note, /26% đến 58%/, 'shows the sampling range')
  assert.match(t.note, /sai số lấy mẫu/)
  assert.equal(t.error, false)
})

test('cases outside the validated scope say so instead of showing a number', () => {
  assert.equal(winChanceText({ status: 'unavailable', reason: 'held-item' }).headline, null)
  assert.match(winChanceText({ status: 'unavailable', reason: 'held-item' }).note, /giữ vật phẩm/)
  assert.match(winChanceText({ status: 'unavailable', reason: 'empty' }).note, /trống/)
  assert.match(winChanceText({ status: 'unavailable', reason: 'team-size' }).note, /4–6 Pokémon/)
  assert.match(winChanceText({ status: 'unavailable', reason: 'level' }).note, /27–46/)
})

test('running, idle and failures have their own text; failures are errors without a number', () => {
  assert.match(winChanceText({ status: 'running' }).note, /Đang mô phỏng/)
  assert.equal(winChanceText({ status: 'idle' }).headline, null)
  const late = winChanceText({ status: 'failed', code: 'deadline' })
  assert.equal(late.headline, null)
  assert.equal(late.error, true)
  assert.match(late.note, /30 giây/)
  assert.match(winChanceText({ status: 'failed', code: 'worker' }).note, /thử lại/i)
  assert.match(winChanceText({ status: 'failed', code: 'unknown' }).note, /thử lại/i)
})
